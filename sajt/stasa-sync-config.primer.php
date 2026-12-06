<?php
// Podešavanja za stasa-sync.php. Sačuvaj kao stasa-sync-config.php pored skripte (NE u public_html).
return [
    // Putanja do wp-config.php sajta (u cPanel-u: File Manager -> public_html)
    'wp_config' => '/home/KORISNIK/public_html/wp-config.php',

    // Stasa Magacin baza (isto kao app/config.js)
    'supabase_url' => 'https://qrbuszrmrwrxmuvipuiv.supabase.co',
    'supabase_key' => 'sb_publishable_-K282nI4T-8eHzz0VJkpgg_f8Vx9wy3',

    // Nalog "sajt": sme samo da šalje spisak proizvoda sa sajta, ne vidi i ne menja ništa drugo
    'email' => 'sajt@magacin.local',
    'password' => 'LOZINKA',
];
