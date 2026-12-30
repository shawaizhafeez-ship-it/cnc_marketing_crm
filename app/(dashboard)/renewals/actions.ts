"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logEmailSend } from "@/lib/email/log-email";
import {
  generateRenewalEmailHtml,
  generateYearlyRenewalEmailHtml,
  getYearlyRenewalSubject,
  renderCustomRenewalTemplate,
  RENEWAL_EMAIL_SUBJECT,
  type YearlyRenewalMode,
} from "@/lib/email/renewal-template";
import { RENEWAL_CC, sendEmail, testSmtpConnection as testSmtp } from "@/lib/email/smtp";
import {
  computeRenewalStats,
  describeRenewalPeriod,
  getAvailableMonthsYears,
  prepareEmailData,
  prepareEmailDataByPeriod,
} from "@/lib/renewals/prepare-email-data";
import type { RenewalTemplate } from "@/lib/renewals/template-types";
import type {
  CertificateRow,
  GroupedRenewalEmail,
  RenewalBatchResult,
  RenewalPreviewResult,
  SendRenewalResult,
} from "@/lib/renewals/types";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("You must be signed in.");
  }

  return { supabase, userId: user.id };
}

async function fetchAllActiveCertificates(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<CertificateRow[]> {
  const { data, error } = await supabase
    .from("certificates")
    .select(
      "id, certificate_no, company_name, item, expiry_date, recipient_email, renewal_amount, ops_status, contact_person"
    )
    .neq("ops_status", "done")
    .order("expiry_date", { ascending: true });

  if (error) {
    throw new Error(`Failed to load certificates: ${error.message}`);
  }

  return (data ?? []).filter(
    (row) => row.ops_status.trim().toLowerCase() !== "done"
  ) as CertificateRow[];
}

function validateMonthYear(month: number, year: number) {
  if (month < 1 || month > 12) {
    throw new Error("Invalid month selected.");
  }
  if (year < 2020 || year > 2100) {
    throw new Error("Invalid year selected.");
  }
}

export async function getRenewalPeriodOptions() {
  const { supabase } = await requireUser();
  const certificates = await fetchAllActiveCertificates(supabase);
  return getAvailableMonthsYears(certificates);
}

export async function getRenewalData(month: number, year: number) {
  validateMonthYear(month, year);
  const { supabase } = await requireUser();
  const certificates = await fetchAllActiveCertificates(supabase);
  const { emailData, filteredCertificates } = prepareEmailData(
    certificates,
    month,
    year
  );
  const stats = computeRenewalStats(filteredCertificates);
  const options = getAvailableMonthsYears(certificates);

  return {
    emailData,
    certificates: filteredCertificates,
    stats,
    options,
    month,
    year,
  };
}

export async function getRenewalPreview(
  recipientEmail: string,
  month: number,
  year: number
): Promise<RenewalPreviewResult | { error: string }> {
  try {
    validateMonthYear(month, year);
    const { supabase } = await requireUser();
    const certificates = await fetchAllActiveCertificates(supabase);
    const { emailData } = prepareEmailData(certificates, month, year);
    const normalized = recipientEmail.trim().toLowerCase();
    const group = emailData[normalized];

    if (!group) {
      return { error: "No certificates found for this recipient in the selected period." };
    }

    const html = generateRenewalEmailHtml(group.certificates);

    return {
      recipientEmail: group.recipientEmail,
      company: group.company,
      subject: RENEWAL_EMAIL_SUBJECT,
      html,
      certificateCount: group.certificateCount,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to generate preview",
    };
  }
}

async function sendOneRenewalEmail(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  recipientEmail: string,
  month: number,
  year: number
): Promise<SendRenewalResult> {
  const certificates = await fetchAllActiveCertificates(supabase);
  const { emailData } = prepareEmailData(certificates, month, year);
  const group = emailData[recipientEmail.trim().toLowerCase()];

  if (!group) {
    return {
      recipientEmail,
      company: "",
      certificateCount: 0,
      success: false,
      message: "Recipient not found in filtered data",
    };
  }

  const html = generateRenewalEmailHtml(group.certificates);
  const sendResult = await sendEmail({
    to: group.recipientEmail,
    subject: RENEWAL_EMAIL_SUBJECT,
    html,
    cc: RENEWAL_CC,
    account: "renewal",
  });

  if (sendResult.success) {
    await logEmailSend(supabase, {
      emailType: "renewal",
      recipientEmail: group.recipientEmail,
      companyName: group.company,
      subject: RENEWAL_EMAIL_SUBJECT,
      certificateCount: group.certificateCount,
      status: "sent",
      smtpMessageId: sendResult.messageId,
      sentBy: userId,
    });

    return {
      recipientEmail: group.recipientEmail,
      company: group.company,
      certificateCount: group.certificateCount,
      success: true,
      message: "Email sent successfully",
    };
  }

  await logEmailSend(supabase, {
    emailType: "renewal",
    recipientEmail: group.recipientEmail,
    companyName: group.company,
    subject: RENEWAL_EMAIL_SUBJECT,
    certificateCount: group.certificateCount,
    status: "failed",
    errorMessage: sendResult.error,
    sentBy: userId,
  });

  return {
    recipientEmail: group.recipientEmail,
    company: group.company,
    certificateCount: group.certificateCount,
    success: false,
    message: sendResult.error,
  };
}

export async function sendRenewalBatch(
  month: number,
  year: number
): Promise<RenewalBatchResult | { error: string }> {
  try {
    validateMonthYear(month, year);
    const { supabase, userId } = await requireUser();
    const certificates = await fetchAllActiveCertificates(supabase);
    const { emailData } = prepareEmailData(certificates, month, year);
    const recipients = Object.keys(emailData);

    const results: SendRenewalResult[] = [];

    for (const recipientEmail of recipients) {
      const result = await sendOneRenewalEmail(
        supabase,
        userId,
        recipientEmail,
        month,
        year
      );
      results.push(result);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const successful = results.filter((r) => r.success).length;
    const failed = results.length - successful;

    return {
      results,
      successful,
      failed,
      total: results.length,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Batch send failed",
    };
  }
}

export async function sendSingleRenewalEmail(
  recipientEmail: string,
  month: number,
  year: number
): Promise<SendRenewalResult | { error: string }> {
  try {
    validateMonthYear(month, year);
    const { supabase, userId } = await requireUser();
    return sendOneRenewalEmail(supabase, userId, recipientEmail, month, year);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Send failed",
    };
  }
}

export async function testSmtpConnection() {
  await requireUser();
  return testSmtp("renewal");
}

// ---------------------------------------------------------------------------
// Yearly / "expired up to year" campaigns
//
// These power the "Yearly campaign" filter on /renewals. An operator can send
// one grouped email per recipient to every client whose certificate(s) expired
// in (mode "year") or on/before ("up_to_year") a chosen year — for example
// "everyone whose certificate expired up to 2025".
// ---------------------------------------------------------------------------

function validateYear(year: number) {
  if (!Number.isFinite(year) || year < 2020 || year > 2100) {
    throw new Error("Invalid year selected.");
  }
}

export async function getYearlyRenewalData(
  year: number,
  mode: YearlyRenewalMode
) {
  validateYear(year);
  if (mode !== "year" && mode !== "up_to_year") {
    throw new Error("Invalid period mode for a yearly campaign.");
  }

  const { supabase } = await requireUser();
  const certificates = await fetchAllActiveCertificates(supabase);
  const { emailData, filteredCertificates } = prepareEmailDataByPeriod(
    certificates,
    mode,
    year
  );
  const stats = computeRenewalStats(filteredCertificates);
  const options = getAvailableMonthsYears(certificates);

  return {
    emailData,
    certificates: filteredCertificates,
    stats,
    options,
    year,
    mode,
  };
}

async function fetchRenewalTemplateById(
  supabase: Awaited<ReturnType<typeof createClient>>,
  templateId: string
): Promise<RenewalTemplate | null> {
  const { data, error } = await supabase
    .from("renewal_templates")
    .select("*")
    .eq("id", templateId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load renewal template: ${error.message}`);
  }

  return (data as RenewalTemplate | null) ?? null;
}

async function resolveYearlyEmailContent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  group: GroupedRenewalEmail,
  year: number,
  mode: YearlyRenewalMode,
  templateId?: string | null
): Promise<{ subject: string; html: string }> {
  if (templateId) {
    const template = await fetchRenewalTemplateById(supabase, templateId);
    if (template) {
      return renderCustomRenewalTemplate(
        { subject: template.subject, htmlContent: template.html_content },
        group.certificates,
        {
          companyName: group.company,
          recipientEmail: group.recipientEmail,
          periodLabel: describeRenewalPeriod(mode, year),
          year,
          certificateCount: group.certificateCount,
        }
      );
    }
  }

  return {
    subject: getYearlyRenewalSubject(mode),
    html: generateYearlyRenewalEmailHtml(group.certificates),
  };
}

export async function getYearlyRenewalPreview(
  recipientEmail: string,
  year: number,
  mode: YearlyRenewalMode,
  templateId?: string | null
): Promise<RenewalPreviewResult | { error: string }> {
  try {
    validateYear(year);
    const { supabase } = await requireUser();
    const certificates = await fetchAllActiveCertificates(supabase);
    const { emailData } = prepareEmailDataByPeriod(certificates, mode, year);
    const group = emailData[recipientEmail.trim().toLowerCase()];

    if (!group) {
      return {
        error: "No certificates found for this recipient in the selected period.",
      };
    }

    const { subject, html } = await resolveYearlyEmailContent(
      supabase,
      group,
      year,
      mode,
      templateId
    );

    return {
      recipientEmail: group.recipientEmail,
      company: group.company,
      subject,
      html,
      certificateCount: group.certificateCount,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to generate preview",
    };
  }
}

async function sendOneYearlyRenewalEmail(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  recipientEmail: string,
  year: number,
  mode: YearlyRenewalMode,
  templateId?: string | null
): Promise<SendRenewalResult> {
  const certificates = await fetchAllActiveCertificates(supabase);
  const { emailData } = prepareEmailDataByPeriod(certificates, mode, year);
  const group = emailData[recipientEmail.trim().toLowerCase()];

  if (!group) {
    return {
      recipientEmail,
      company: "",
      certificateCount: 0,
      success: false,
      message: "Recipient not found in filtered data",
    };
  }

  const { subject, html } = await resolveYearlyEmailContent(
    supabase,
    group,
    year,
    mode,
    templateId
  );
  const sendResult = await sendEmail({
    to: group.recipientEmail,
    subject,
    html,
    cc: RENEWAL_CC,
    account: "renewal",
  });

  if (sendResult.success) {
    await logEmailSend(supabase, {
      emailType: "renewal",
      recipientEmail: group.recipientEmail,
      companyName: group.company,
      subject,
      certificateCount: group.certificateCount,
      status: "sent",
      smtpMessageId: sendResult.messageId,
      sentBy: userId,
    });

    return {
      recipientEmail: group.recipientEmail,
      company: group.company,
      certificateCount: group.certificateCount,
      success: true,
      message: "Email sent successfully",
    };
  }

  await logEmailSend(supabase, {
    emailType: "renewal",
    recipientEmail: group.recipientEmail,
    companyName: group.company,
    subject,
    certificateCount: group.certificateCount,
    status: "failed",
    errorMessage: sendResult.error,
    sentBy: userId,
  });

  return {
    recipientEmail: group.recipientEmail,
    company: group.company,
    certificateCount: group.certificateCount,
    success: false,
    message: sendResult.error,
  };
}

export async function sendYearlyRenewalBatch(
  year: number,
  mode: YearlyRenewalMode,
  templateId?: string | null
): Promise<RenewalBatchResult | { error: string }> {
  try {
    validateYear(year);
    if (mode !== "year" && mode !== "up_to_year") {
      return { error: "Invalid period mode for a yearly campaign." };
    }

    const { supabase, userId } = await requireUser();
    const certificates = await fetchAllActiveCertificates(supabase);
    const { emailData } = prepareEmailDataByPeriod(certificates, mode, year);
    const recipients = Object.keys(emailData);

    const results: SendRenewalResult[] = [];

    for (const recipientEmail of recipients) {
      const result = await sendOneYearlyRenewalEmail(
        supabase,
        userId,
        recipientEmail,
        year,
        mode,
        templateId
      );
      results.push(result);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const successful = results.filter((r) => r.success).length;
    const failed = results.length - successful;

    return {
      results,
      successful,
      failed,
      total: results.length,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Yearly batch send failed",
    };
  }
}

export async function sendSingleYearlyRenewalEmail(
  recipientEmail: string,
  year: number,
  mode: YearlyRenewalMode,
  templateId?: string | null
): Promise<SendRenewalResult | { error: string }> {
  try {
    validateYear(year);
    const { supabase, userId } = await requireUser();
    return sendOneYearlyRenewalEmail(
      supabase,
      userId,
      recipientEmail,
      year,
      mode,
      templateId
    );
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Send failed",
    };
  }
}

// ---------------------------------------------------------------------------
// Custom renewal templates (CRUD for the Renewals tab)
// ---------------------------------------------------------------------------

export type RenewalTemplateActionState = {
  error?: string;
  success?: string;
};

export async function listRenewalTemplates(): Promise<RenewalTemplate[]> {
  try {
    const { supabase } = await requireUser();
    const { data, error } = await supabase
      .from("renewal_templates")
      .select("*")
      .eq("is_active", true)
      .order("updated_at", { ascending: false });

    if (error) {
      // Table may not exist until migration 016 is applied.
      console.error("listRenewalTemplates failed:", error.message);
      return [];
    }

    return (data ?? []) as RenewalTemplate[];
  } catch (error) {
    console.error("listRenewalTemplates failed:", error);
    return [];
  }
}

export async function createRenewalTemplate(
  _prev: RenewalTemplateActionState,
  formData: FormData
): Promise<RenewalTemplateActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const htmlContent = String(formData.get("html_content") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!name) return { error: "Template name is required." };
  if (!subject) return { error: "Subject is required." };
  if (!htmlContent) return { error: "HTML content is required." };

  try {
    const { supabase, userId } = await requireUser();
    const { error } = await supabase.from("renewal_templates").insert({
      name,
      subject,
      html_content: htmlContent,
      description: description || null,
      is_active: true,
      created_by: userId,
    });

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/renewals");
    return { success: "Template created." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not create template.",
    };
  }
}

export async function deleteRenewalTemplate(
  id: string
): Promise<RenewalTemplateActionState> {
  if (!id) return { error: "Missing template id." };

  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("renewal_templates")
      .delete()
      .eq("id", id);

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/renewals");
    return { success: "Template deleted." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not delete template.",
    };
  }
}

