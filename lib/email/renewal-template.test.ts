import { describe, expect, it } from "vitest";
import {
  buildRenewalTemplateVariables,
  renderCustomRenewalTemplate,
} from "@/lib/email/renewal-template";
import type { TemplateCertificate } from "@/lib/renewals/types";

const certs: TemplateCertificate[] = [
  {
    certificateNo: "C1",
    item: "PPE",
    expiry: "10/05/2024",
    companyName: "ACME",
    renewalAmount: "50",
  },
  {
    certificateNo: "C2",
    item: "Gloves",
    expiry: "16/03/2025",
    companyName: "ACME",
    renewalAmount: "20",
  },
];

describe("renderCustomRenewalTemplate", () => {
  it("replaces known variables and injects the certificate list", () => {
    const result = renderCustomRenewalTemplate(
      {
        subject: "Renewal for {company_name}",
        htmlContent:
          "<p>Hi {company_name}, you have {certificate_count} certs</p><ol>{certificate_list}</ol>{footer}",
      },
      certs,
      {
        companyName: "ACME",
        recipientEmail: "a@example.com",
        periodLabel: "up to 2025",
        year: 2025,
      }
    );

    expect(result.subject).toBe("Renewal for ACME");
    expect(result.html).toContain("Hi ACME, you have 2 certs");
    expect(result.html).toContain("C1");
    expect(result.html).toContain("C2");
    expect(result.html).toContain("Our Bank Detail");
    expect(result.html).not.toContain("{certificate_list}");
  });

  it("computes totals and leaves unknown variables untouched", () => {
    const vars = buildRenewalTemplateVariables(certs, {
      companyName: "ACME",
      recipientEmail: "a@example.com",
      periodLabel: "2025",
      year: 2025,
    });
    expect(vars.total_renewal_amount).toBe("70");
    expect(vars.certificate_count).toBe("2");
    expect(vars.year).toBe("2025");

    const result = renderCustomRenewalTemplate(
      { subject: "S", htmlContent: "<p>{unknown_var}</p>" },
      certs,
      {
        companyName: "ACME",
        recipientEmail: "a@example.com",
        periodLabel: "2025",
      }
    );
    expect(result.html).toContain("{unknown_var}");
  });
});
