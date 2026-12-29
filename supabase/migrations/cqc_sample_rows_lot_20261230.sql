-- APPLIED 2026-12-30 (Tarek 'Add the column'; the DB is shared with production).
-- Client QC citrus: the lot each sample belongs to. Additive: older pages ignore the column.
alter table public.cqc_sample_rows add column if not exists sample_lot text;
notify pgrst, 'reload schema';
