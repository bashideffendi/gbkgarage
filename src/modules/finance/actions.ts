"use server";

import { revalidatePath } from "next/cache";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { wibToUtc } from "@/lib/date";
import { accountSchema, adjustBalanceSchema, categorySchema, expenseSchema, transferSchema, voidExpenseSchema } from "./schema";

// Mutasi keuangan (OWNER). Zod → finance.write → transaksi → audit. Setiap uang bergerak = CashEntry.

/** Tanggal yang dipilih → pukul 12.00 WIB, kecuali hari ini (pakai jam sekarang) supaya urutan buku kas wajar. */
function entryDate(dateKey: string, now = new Date()): Date {
  const noon = wibToUtc(dateKey, "12:00");
  const startTomorrow = wibToUtc(dateKey, "00:00").getTime() + 86_400_000;
  if (now.getTime() >= wibToUtc(dateKey, "00:00").getTime() && now.getTime() < startTomorrow) return now;
  if (noon.getTime() > now.getTime()) throw new UserFacingError("Tanggal tidak boleh di masa depan.");
  return noon;
}

async function activeAccount(tx: Tx, accountId: string) {
  const acc = await tx.cashAccount.findUnique({ where: { id: accountId }, select: { id: true, name: true, active: true } });
  if (!acc?.active) throw new UserFacingError("Akun kas tidak aktif.");
  return acc;
}

export async function createExpense(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: expenseSchema,
    permission: "finance.write",
    run: async ({ tx, data, user }) => {
      const date = entryDate(data.date);
      await activeAccount(tx, data.accountId);
      const cat = await tx.expenseCategory.findUnique({ where: { id: data.categoryId }, select: { name: true, active: true } });
      if (!cat?.active) throw new UserFacingError("Kategori tidak aktif.");
      const e = await tx.expense.create({
        data: { date, categoryId: data.categoryId, accountId: data.accountId, amount: data.amount, note: data.note || null, actorId: user.id },
        select: { id: true },
      });
      await tx.cashEntry.create({ data: { accountId: data.accountId, date, direction: "OUT", amount: data.amount, kind: "EXPENSE", refId: e.id, note: data.note ? `${cat.name}: ${data.note}` : cat.name, actorId: user.id } });
      return { result: e, audit: { action: "expense.create", entity: "expense", entityId: e.id, diff: { amount: data.amount, category: cat.name, date: data.date } } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

/** Batalkan pengeluaran: kas dikembalikan lewat entri ADJUSTMENT IN, baris tetap untuk jejak audit. */
export async function voidExpense(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: voidExpenseSchema,
    permission: "finance.write",
    run: async ({ tx, data, user }) => {
      await tx.$queryRaw`SELECT id FROM expense WHERE id = ${data.expenseId} FOR UPDATE`;
      const e = await tx.expense.findUnique({ where: { id: data.expenseId }, select: { id: true, amount: true, accountId: true, voidedAt: true, date: true } });
      if (!e) throw new UserFacingError("Pengeluaran tidak ditemukan.");
      if (e.voidedAt) throw new UserFacingError("Pengeluaran ini sudah dibatalkan.");
      const now = new Date();
      await tx.expense.update({ where: { id: e.id }, data: { voidedAt: now, voidReason: data.reason } });
      // Dibalik pada tanggal pengeluaran aslinya, supaya arus kas periode itu bersih.
      await tx.cashEntry.create({ data: { accountId: e.accountId, date: e.date, direction: "IN", amount: e.amount, kind: "ADJUSTMENT", refId: e.id, note: `Batal pengeluaran: ${data.reason}`, actorId: user.id } });
      return { result: null, audit: { action: "expense.void", entity: "expense", entityId: e.id, diff: { amount: e.amount, reason: data.reason } } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

/** Pindah uang antar akun (mis. setor tunai ke bank): dua entri TRANSFER dengan refId yang sama. */
export async function transferBetweenAccounts(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: transferSchema,
    permission: "finance.write",
    run: async ({ tx, data, user }) => {
      const [from, to] = [await activeAccount(tx, data.fromId), await activeAccount(tx, data.toId)];
      const date = entryDate(data.date);
      const ref = `trf_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
      const note = data.note || `${from.name} → ${to.name}`;
      await tx.cashEntry.createMany({
        data: [
          { accountId: from.id, date, direction: "OUT", amount: data.amount, kind: "TRANSFER", refId: ref, note, actorId: user.id },
          { accountId: to.id, date, direction: "IN", amount: data.amount, kind: "TRANSFER", refId: ref, note, actorId: user.id },
        ],
      });
      return { result: null, audit: { action: "cash.transfer", entity: "cash_account", entityId: from.id, diff: { to: to.id, amount: data.amount, ref } } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

export async function saveCashAccount(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: accountSchema,
    permission: "finance.write",
    run: async ({ tx, data }) => {
      const values = { name: data.name, kind: data.kind, accountNumber: data.accountNumber || null, active: data.active };
      if (data.id && !data.active) {
        const cashAccounts = await tx.cashAccount.count({ where: { active: true, kind: "CASH", NOT: { id: data.id } } });
        const current = await tx.cashAccount.findUnique({ where: { id: data.id }, select: { kind: true } });
        if (current?.kind === "CASH" && cashAccounts === 0) throw new UserFacingError("Harus ada minimal satu akun tunai aktif untuk kasir.");
      }
      const row = data.id
        ? await tx.cashAccount.update({ where: { id: data.id }, data: values, select: { id: true } })
        : await tx.cashAccount.create({ data: { ...values, sortOrder: 100 }, select: { id: true } });
      return { result: row, audit: { action: data.id ? "cash_account.update" : "cash_account.create", entity: "cash_account", entityId: row.id, diff: values } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

/** Samakan saldo akun dengan saldo sebenarnya: selisihnya dicatat sebagai ADJUSTMENT. */
export async function adjustAccountBalance(input: unknown): Promise<ActionResult<{ diff: number }>> {
  const res = await runAction({
    input,
    schema: adjustBalanceSchema,
    permission: "finance.write",
    run: async ({ tx, data, user }) => {
      await activeAccount(tx, data.accountId);
      await tx.$queryRaw`SELECT id FROM cash_account WHERE id = ${data.accountId} FOR UPDATE`;
      const sums = await tx.cashEntry.groupBy({ by: ["direction"], where: { accountId: data.accountId }, _sum: { amount: true } });
      const balance = (sums.find((s) => s.direction === "IN")?._sum.amount ?? 0) - (sums.find((s) => s.direction === "OUT")?._sum.amount ?? 0);
      const diff = data.actual - balance;
      if (diff === 0) throw new UserFacingError("Saldo sudah sama, tidak ada yang disesuaikan.");
      await tx.cashEntry.create({ data: { accountId: data.accountId, date: new Date(), direction: diff > 0 ? "IN" : "OUT", amount: Math.abs(diff), kind: "ADJUSTMENT", note: data.note, actorId: user.id } });
      return { result: { diff }, audit: { action: "cash.adjust", entity: "cash_account", entityId: data.accountId, diff: { from: balance, to: data.actual, note: data.note } } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

export async function saveExpenseCategory(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: categorySchema,
    permission: "finance.write",
    run: async ({ tx, data }) => {
      const dup = await tx.expenseCategory.findFirst({ where: { name: { equals: data.name, mode: "insensitive" }, NOT: data.id ? { id: data.id } : undefined }, select: { id: true } });
      if (dup) throw new UserFacingError("Kategori dengan nama itu sudah ada.");
      const row = data.id
        ? await tx.expenseCategory.update({ where: { id: data.id }, data: { name: data.name, active: data.active }, select: { id: true } })
        : await tx.expenseCategory.create({ data: { name: data.name }, select: { id: true } });
      return { result: row, audit: { action: data.id ? "expense_category.update" : "expense_category.create", entity: "expense_category", entityId: row.id, diff: { name: data.name, active: data.active } } };
    },
  });
  if (res.ok) revalidateFinance();
  return res;
}

function revalidateFinance() {
  revalidatePath("/admin/keuangan", "layout");
  revalidatePath("/admin/analitik");
  revalidatePath("/admin");
}
