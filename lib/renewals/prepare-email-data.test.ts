import { describe, expect, it } from "vitest";
import {
  describeRenewalPeriod,
  filterActiveCertificates,
  filterCertificatesByExpiryMonth,
  filterCertificatesByExpiryPeriod,
  filterCertificatesByExpiryYear,
  filterCertificatesExpiredUpToYear,
  groupCertificatesByEmail,
  isExpiryPeriodMode,
  prepareEmailData,
  prepareEmailDataByPeriod,
} from "@/lib/renewals/prepare-email-data";
import type { CertificateRow } from "@/lib/renewals/types";

const sampleCerts: CertificateRow[] = [
  {
    id: "1",
    certificate_no: "C001",
    company_name: "ACME",
    item: "PPE",
    expiry_date: "2026-03-16",
    recipient_email: "a@example.com",
    renewal_amount: 50,
    ops_status: "",
    contact_person: null,
  },
  {
    id: "2",
    certificate_no: "C002",
    company_name: "ACME",
    item: "Gloves",
    expiry_date: "2026-03-20",
    recipient_email: "a@example.com",
    renewal_amount: 30,
    ops_status: "",
    contact_person: null,
  },
  {
    id: "3",
    certificate_no: "C003",
    company_name: "Beta",
    item: "Mask",
    expiry_date: "2026-03-10",
    recipient_email: "b@example.com",
    renewal_amount: 40,
    ops_status: "done",
    contact_person: null,
  },
];

describe("prepareEmailData", () => {
  it("excludes done ops status and groups by email", () => {
    const { emailData, filteredCertificates } = prepareEmailData(
      sampleCerts,
      3,
      2026
    );

    expect(filteredCertificates).toHaveLength(2);
    expect(Object.keys(emailData)).toEqual(["a@example.com"]);
    expect(emailData["a@example.com"].certificateCount).toBe(2);
  });

  it("filters by expiry month", () => {
    const filtered = filterCertificatesByExpiryMonth(sampleCerts, 3, 2026);
    expect(filtered).toHaveLength(3);
    const april = filterCertificatesByExpiryMonth(sampleCerts, 4, 2026);
    expect(april).toHaveLength(0);
  });

  it("filters active certificates", () => {
    const active = filterActiveCertificates(sampleCerts);
    expect(active).toHaveLength(2);
  });

  it("groups multiple certs per email", () => {
    const active = filterActiveCertificates(sampleCerts);
    const grouped = groupCertificatesByEmail(active);
    expect(grouped["a@example.com"].certificates).toHaveLength(2);
  });
});

describe("year-based filtering", () => {
  const certs: CertificateRow[] = [
    {
      id: "1",
      certificate_no: "C001",
      company_name: "Old Co",
      item: "PPE",
      expiry_date: "2024-05-10",
      recipient_email: "old@example.com",
      renewal_amount: 10,
      ops_status: "",
      contact_person: null,
    },
    {
      id: "2",
      certificate_no: "C002",
      company_name: "ACME",
      item: "Gloves",
      expiry_date: "2025-03-16",
      recipient_email: "acme@example.com",
      renewal_amount: 20,
      ops_status: "",
      contact_person: null,
    },
    {
      id: "3",
      certificate_no: "C003",
      company_name: "ACME",
      item: "Mask",
      expiry_date: "2025-12-31",
      recipient_email: "acme@example.com",
      renewal_amount: 30,
      ops_status: "",
      contact_person: null,
    },
    {
      id: "4",
      certificate_no: "C004",
      company_name: "Future Co",
      item: "Helmet",
      expiry_date: "2026-01-01",
      recipient_email: "future@example.com",
      renewal_amount: 40,
      ops_status: "",
      contact_person: null,
    },
    {
      id: "5",
      certificate_no: "C005",
      company_name: "Done Co",
      item: "Shoes",
      expiry_date: "2025-07-01",
      recipient_email: "done@example.com",
      renewal_amount: 50,
      ops_status: "done",
      contact_person: null,
    },
  ];

  it("filters certificates by whole expiry year", () => {
    const result = filterCertificatesByExpiryYear(certs, 2025);
    expect(result.map((c) => c.certificate_no)).toEqual(["C002", "C003", "C005"]);
  });

  it("filters certificates expired up to (and including) a year", () => {
    const result = filterCertificatesExpiredUpToYear(certs, 2025);
    expect(result.map((c) => c.certificate_no)).toEqual([
      "C001",
      "C002",
      "C003",
      "C005",
    ]);
  });

  it("excludes done certificates when preparing yearly data", () => {
    const { filteredCertificates, emailData } = prepareEmailDataByPeriod(
      certs,
      "up_to_year",
      2025
    );
    // C005 is done and must be excluded
    expect(filteredCertificates.map((c) => c.certificate_no)).toEqual([
      "C001",
      "C002",
      "C003",
    ]);
    expect(emailData["acme@example.com"].certificateCount).toBe(2);
    expect(emailData["old@example.com"]).toBeDefined();
  });

  it("supports month mode through the period dispatcher", () => {
    const byMonth = filterCertificatesByExpiryPeriod(certs, "month", 2025, 3);
    expect(byMonth.map((c) => c.certificate_no)).toEqual(["C002"]);
    // month mode without a month yields nothing
    expect(filterCertificatesByExpiryPeriod(certs, "month", 2025)).toHaveLength(0);
  });

  it("describes the active period", () => {
    expect(describeRenewalPeriod("month", 2026, 3)).toBe("March 2026");
    expect(describeRenewalPeriod("year", 2025)).toBe("2025");
    expect(describeRenewalPeriod("up_to_year", 2025)).toBe("up to 2025");
  });

  it("guards the period mode", () => {
    expect(isExpiryPeriodMode("month")).toBe(true);
    expect(isExpiryPeriodMode("year")).toBe(true);
    expect(isExpiryPeriodMode("up_to_year")).toBe(true);
    expect(isExpiryPeriodMode("bogus")).toBe(false);
    expect(isExpiryPeriodMode(undefined)).toBe(false);
  });
});
