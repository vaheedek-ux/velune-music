import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://oloccfgxhkqpeauoyqzi.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_QEOwqE0_P3Y5RO6cgz_73w_PoIiAzYe';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
