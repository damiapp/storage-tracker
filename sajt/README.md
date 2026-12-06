# Uvoz sa sajta stasa.rs (jednom dnevno)

Kolona **Magacin** u programu = stanje na sajtu. Da bi to moglo da se proverava svaki dan,
mala PHP skripta na serveru sajta (SkyHosting cPanel) jednom dnevno pročita proizvode iz baze sajta
i pošalje ih u Stasa Magacin bazu. U programu, kartica **Sajt** (samo za Stašu) prikazuje šta se ne slaže.

```
baza sajta (WooCommerce)  →  stasa-sync.php (Cron Job, 1x dnevno)  →  Stasa Magacin baza  →  program, kartica „Sajt"
```

- Čita samo proizvode i varijacije: naziv, šifra (SKU), kategorija, stanje, cena. Porudžbine, kupce i korisnike ne dira.
- Bazu sajta čita lokalno na serveru, sa podacima iz `wp-config.php`. Ne treba „Remote Database Access“
  i tu ne treba ništa dodavati (pogotovo ne `%`, to bi otvorilo bazu sajta celom internetu).
- Šalje preko naloga `sajt@magacin.local`, koji sme samo da pošalje spisak. Ne vidi i ne menja ništa drugo.
- Program ništa ne menja sam: prikazuje razlike, a Staša klikne „Preuzmi“ (i to može da poništi).

## Postavljanje (jednom, ~10 minuta)

1. **cPanel → File Manager.** U početnom folderu (`/home/KORISNIK`, iznad `public_html`) napravi folder
   `stasa-magacin` i u njega otpremi dva fajla:
   - `stasa-sync.php`
   - `stasa-sync-config.php` (dobija se posebno, sa lozinkom; primer je `stasa-sync-config.primer.php`)

   Ne stavljaj ih u `public_html`.
2. Otvori `stasa-sync-config.php` (Edit) i proveri `wp_config`: putanja do `wp-config.php` sajta, obično
   `/home/KORISNIK/public_html/wp-config.php`. Tačno ime KORISNIK piše u cPanel-u levo, pod „Home Directory“.
3. **cPanel → Cron Jobs → Add New Cron Job**
   - Minute `17`, Hour `5`, Day `*`, Month `*`, Weekday `*` (svaki dan u 5:17 ujutru)
   - Command:
     ```
     /usr/local/bin/php /home/KORISNIK/stasa-magacin/stasa-sync.php >> /home/KORISNIK/stasa-magacin/uvoz.log 2>&1
     ```
4. Proba odmah: privremeno podesi cron na svaki minut (`*` svuda), sačekaj minut, pa vrati na 5:17.
   U `uvoz.log` treba da piše npr. `1396 proizvoda sa sajta, od toga 177 sa praćenjem količine` i `Poslato.`
   Ako cPanel ima **Terminal**, može i ovako:
   `php ~/stasa-magacin/stasa-sync.php --proba` (samo čita, ništa ne šalje), pa bez `--proba`.

## Šta program poredi (kartica Sajt)

| Filter | Značenje | Šta može |
|---|---|---|
| Druga količina | sajt prati tačnu količinu i ona nije ista kao Magacin | Preuzmi (jedan ili svi) |
| Ima/nema se ne slaže | sajt ne prati količinu, samo „ima/nema“, a Magacin kaže drugo | ispravi na sajtu ili u Magacinu |
| Druga cena | redovna cena na sajtu ≠ prodajna cena u programu | Preuzmi cenu (ide i u Shop NS) |
| Nije na sajtu | u programu jeste, na sajtu nema | proveri naziv/šifru |
| Samo na sajtu | objavljeno na sajtu, u programu nema | Dodaj u program |

Proizvod iz programa se poveže sa sajtom po šifri (SKU), pa po istom nazivu. Posle toga program pamti
ID sa sajta, pa veza ostaje i kad se naziv kasnije promeni.

**Važno:** na sajtu (decembar 2026) samo ~177 proizvoda ima uključeno praćenje količine. Za ostale WooCommerce
zna samo „na stanju / nema“, pa tačna količina ne može da se uporedi. Da bi Magacin i sajt bili isto,
na sajtu za svaki proizvod uključi: Proizvod → Zalihe → **Upravljaj zalihama** i upiši količinu.

## Ako nešto ne radi

- U programu piše „Uvoz kasni više od dan i po“: pogledaj `uvoz.log` na serveru.
- `GREŠKA: Ne nalazim wp-config.php`: pogrešna putanja u `stasa-sync-config.php`.
- `GREŠKA: Prijava naloga sajt nije uspela`: pogrešna lozinka u podešavanjima ili je nalog obrisan.
- Hosting blokira izlazne veze: zamoli SkyHosting podršku da dozvoli HTTPS ka `qrbuszrmrwrxmuvipuiv.supabase.co`.
