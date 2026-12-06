-- New enum values live in their own migration (see 20260930000200).
--   file_flagged = tells staff the malware scan rejected an uploaded file.
alter type public.notification_type add value if not exists 'file_flagged';
