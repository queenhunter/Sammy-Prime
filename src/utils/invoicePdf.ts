import { jsPDF } from "jspdf";

export interface InvoiceCompanyProfile {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  declaration?: string;
  authorisedSignatory?: string;
  currencySymbol?: string;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unit?: string;
  rate: number;
  discount?: number;
  amount: number;
}

export interface InvoicePdfData {
  company: InvoiceCompanyProfile;
  invoiceNumber: string;
  invoiceDate: string;
  voucherType: string;
  partyName: string;
  partyAddress?: string;
  narration?: string;
  items: InvoiceLineItem[];
  totalAmount: number;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`.trim();
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return `${h ? ONES[h] + " Hundred" : ""}${h && rem ? " " : ""}${rem ? twoDigits(rem) : ""}`.trim();
}

export function amountInWordsBDT(amount: number): string {
  const whole = Math.floor(Math.abs(amount));
  const poisa = Math.round((Math.abs(amount) - whole) * 100);
  if (whole === 0 && poisa === 0) return "Taka Zero Only";

  let n = whole;
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));

  const takaPart = parts.length ? `Taka ${parts.join(" ")}` : "";
  const poisaPart = poisa ? ` and Poisa ${twoDigits(poisa)}` : "";
  return `${takaPart}${poisaPart} Only`.trim();
}

export function formatBDT(amount: number, symbol = "BDT"): string {
  return `${symbol} ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function exportInvoicePdf(data: InvoicePdfData): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const pageH = 297;
  const marginL = 14;
  const marginR = 14;
  const contentW = pageW - marginL - marginR;
  const symbol = data.company.currencySymbol || "BDT";

  const drawHeader = (isContinuation: boolean) => {
    // Space reserved on top-left for optional user branding/logo
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(data.company.name, marginL, 18);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    let y = 23;
    if (data.company.address) {
      doc.text(data.company.address, marginL, y);
      y += 4;
    }
    const contact = [data.company.phone, data.company.email].filter(Boolean).join(" | ");
    if (contact) {
      doc.text(contact, marginL, y);
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(
      isContinuation ? `${data.voucherType.toUpperCase()} (CONT.)` : data.voucherType.toUpperCase(),
      pageW - marginR,
      18,
      { align: "right" }
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Invoice No: ${data.invoiceNumber}`, pageW - marginR, 24, { align: "right" });
    doc.text(`Date: ${data.invoiceDate}`, pageW - marginR, 29, { align: "right" });

    doc.setDrawColor(180);
    doc.line(marginL, 34, pageW - marginR, 34);

    if (!isContinuation) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("Bill To:", marginL, 40);
      doc.setFont("helvetica", "normal");
      doc.text(data.partyName || "Cash / Party", marginL + 14, 40);
      if (data.partyAddress) {
        doc.text(data.partyAddress, marginL + 14, 45);
      }
      return 52;
    }
    return 40;
  };

  const drawTableHeader = (y: number) => {
    doc.setFillColor(240, 242, 245);
    doc.rect(marginL, y, contentW, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("#", marginL + 2, y + 4.8);
    doc.text("Description", marginL + 10, y + 4.8);
    doc.text("Qty", marginL + 112, y + 4.8, { align: "right" });
    doc.text("Rate", marginL + 138, y + 4.8, { align: "right" });
    doc.text("Disc", marginL + 156, y + 4.8, { align: "right" });
    doc.text("Amount", pageW - marginR - 2, y + 4.8, { align: "right" });
    return y + 9;
  };

  let y = drawHeader(false);
  y = drawTableHeader(y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  const items = data.items.length > 0
    ? data.items
    : [{ description: data.narration || `${data.voucherType} Voucher`, quantity: 1, rate: data.totalAmount, amount: data.totalAmount }];

  items.forEach((item, idx) => {
    const descLines = doc.splitTextToSize(item.description, 94) as string[];
    const rowH = Math.max(6, descLines.length * 4.2 + 2);

    if (y + rowH > pageH - 25) {
      doc.addPage();
      y = drawHeader(true);
      y = drawTableHeader(y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
    }

    doc.text(String(idx + 1), marginL + 2, y + 4);
    doc.text(descLines, marginL + 10, y + 4);
    doc.text(`${item.quantity}${item.unit ? " " + item.unit : ""}`, marginL + 112, y + 4, { align: "right" });
    doc.text(item.rate.toFixed(2), marginL + 138, y + 4, { align: "right" });
    doc.text((item.discount ?? 0).toFixed(2), marginL + 156, y + 4, { align: "right" });
    doc.text(item.amount.toFixed(2), pageW - marginR - 2, y + 4, { align: "right" });

    doc.setDrawColor(230);
    doc.line(marginL, y + rowH, pageW - marginR, y + rowH);
    y += rowH;
  });

  // Keep Totals + Amount in Words + Declaration + Signatory together
  const footerBlockH = 46;
  if (y + footerBlockH > pageH - 18) {
    doc.addPage();
    y = drawHeader(true);
  }

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Total:", marginL + 130, y);
  doc.text(formatBDT(data.totalAmount, symbol), pageW - marginR - 2, y, { align: "right" });

  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Amount in Words:", marginL, y);
  doc.setFont("helvetica", "normal");
  const wordsLines = doc.splitTextToSize(amountInWordsBDT(data.totalAmount), contentW - 32) as string[];
  doc.text(wordsLines, marginL + 32, y);

  y += Math.max(10, wordsLines.length * 4.5 + 4);
  if (data.company.declaration) {
    doc.setFont("helvetica", "bold");
    doc.text("Declaration:", marginL, y);
    doc.setFont("helvetica", "normal");
    doc.text(data.company.declaration, marginL + 22, y);
  }

  doc.setFont("helvetica", "bold");
  doc.text(
    data.company.authorisedSignatory || "Authorised Signatory",
    pageW - marginR,
    y + 14,
    { align: "right" }
  );

  // Page numbering: Page X of Y
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginR, pageH - 10, { align: "right" });
    doc.setTextColor(0);
  }

  doc.save(`Invoice_${data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
}
