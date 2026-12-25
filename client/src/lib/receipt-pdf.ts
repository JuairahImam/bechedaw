import type { Receipt } from './types';
import { formatDateTime, refName } from './format';

export async function downloadReceipt(receipt: Receipt) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const money = (paisa: number) => `BDT ${(paisa / 100).toFixed(2)}`;
  let y = 20;
  const line = (value: string, bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(bold ? 13 : 10);
    // Render non-Latin text using the browser's installed fonts.
    if (/[^\x20-\x7e]/.test(value)) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to render receipt text');
      ctx.font = `${bold ? 'bold ' : ''}32px sans-serif`;
      const words = value.split(/\s+/);
      const rows: string[] = [];
      let row = '';
      for (const word of words) {
        const next = row ? `${row} ${word}` : word;
        if (row && ctx.measureText(next).width > 1020) { rows.push(row); row = word; }
        else row = next;
      }
      if (row) rows.push(row);
      for (const text of rows) {
        if (y > 275) { pdf.addPage(); y = 20; }
        canvas.width = 1100; canvas.height = 48;
        ctx.font = `${bold ? 'bold ' : ''}32px sans-serif`; ctx.fillStyle = '#17252b';
        ctx.fillText(text, 2, 35, 1090);
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 15, y - 4, 175, 7.6); y += 8;
      }
      return;
    }
    for (const text of pdf.splitTextToSize(value, 178) as string[]) {
      if (y > 275) { pdf.addPage(); y = 20; }
      pdf.text(text, 15, y); y += 6;
    }
  };
  line('Bechedaw - Payment receipt', true);
  line(`Receipt: ${receipt.receiptNumber}`);
  line(`Transaction: ${receipt.transactionId}`);
  line(`Order: ${receipt.order.orderNumber}`);
  line(`Paid: ${formatDateTime(receipt.paidAt)} via ${receipt.provider}`);
  line(`Buyer: ${refName(receipt.buyer)}`);
  line(`Seller: ${refName(receipt.seller, 'Seller')}`);
  y += 5; line('Items', true);
  for (const item of receipt.order.items) {
    line(`${item.title} x ${item.quantity}`);
    line(`${money(item.unitPrice)} each   ${money(item.lineTotal)}`);
  }
  y += 5;
  line(`Subtotal: ${money(receipt.order.subtotal)}`);
  line(`Delivery: ${money(receipt.order.deliveryFee)}`);
  line(`Total paid: ${money(receipt.amount)}`, true);
  pdf.save(`Bechedaw-${receipt.receiptNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}
