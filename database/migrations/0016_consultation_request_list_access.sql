-- Daftar pengajuan untuk Tim Pusat (2D-1), tanpa jawaban formulirnya. Pembagian sementara atas arahan
-- 2 Januari 2027: Super Admin dan Operasional. Manajemen dan Lead Consultant menunggu konfirmasi.
INSERT INTO role_permissions (role_id, permission_key, scope) VALUES
  ('role-super-admin', 'consultation-requests.read', 'all'),
  ('role-operations', 'consultation-requests.read', 'all');
