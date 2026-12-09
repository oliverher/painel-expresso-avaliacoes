// Endereço e chave PÚBLICA (anon) do Supabase. A chave anon é feita para ficar no navegador:
// o acesso é limitado pelas funções painel_* e pelas políticas RLS. Nunca coloque aqui a service_role.
export const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || 'https://frwgvkybjqncjdbxbxut.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZyd2d2a3lianFuY2pkYnhieHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4NDI5MTEsImV4cCI6MjExMjQxODkxMX0.WwBy07v415kvmyZKOVdEWYMZXgplF3t5REjUi2hyIA0';
