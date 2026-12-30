/** Variables a custom renewal template can use. `{certificate_list}` renders the
 * <li> items (wrap it in <ol>/<ul> yourself) and `{footer}` injects the shared
 * bank-details / signature footer. */
export const RENEWAL_TEMPLATE_VARIABLES = [
  "company_name",
  "recipient_email",
  "certificate_count",
  "certificate_list",
  "total_renewal_amount",
  "period_label",
  "year",
  "footer",
] as const;

export type RenewalTemplateVariable = (typeof RENEWAL_TEMPLATE_VARIABLES)[number];

export type RenewalTemplate = {
  id: string;
  name: string;
  subject: string;
  html_content: string;
  description: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Starter HTML for the create-template form. */
export const DEFAULT_RENEWAL_TEMPLATE_HTML = `<p>Hello {company_name},</p>
<p>&nbsp;</p>
<p>Our records show that the following CE certificate(s) have now <strong>expired</strong>:</p>
<ol>{certificate_list}</ol>
<p>&nbsp;</p>
<p>To reinstate your compliance at the standard renewal price, please reply to this email and our renewals team will guide you through the process.</p>
<p>&nbsp;</p>
{footer}`;
