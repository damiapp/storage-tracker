# Baza za Shop Novi Sad (Supabase)

Projekat: `stasa-magacin` (ref `qrbuszrmrwrxmuvipuiv`, region eu-central-1).

Šta je u bazi: samo Shop Novi Sad.
- `ns_items`: artikli u NS (naziv, šifra, kategorija, količina, prodajna cena; `product_ref` = id proizvoda iz Stašinog programa)
- `ns_log`: svaka promena (ko, kad, od-do)
- `profiles`: uloga naloga: `admin` (Staša, vidi sve, menja cene, briše) ili `ns` (Danijela, samo Shop NS, ne menja cene i ne briše)

Sve izmene idu kroz funkcije `ns_adjust`, `ns_set`, `ns_save_item` i `ns_delete_item`. One proveravaju ulogu i pišu istoriju. Direktan upis u tabele nije dozvoljen.
Svaka promena ima svoj `op_id`, pa ista promena ne može da se upiše dvaput kad program ponovo šalje posle prekida veze.

- `site_products`, `site_runs`: proizvodi sa sajta stasa.rs, stižu jednom dnevno (`sajt/README.md`). Čita ih samo admin.

Magacin, Shop NBGD i Belo stanje firme nisu u bazi, nego samo na Stašinom računaru.

## Nalozi
| Ko | Prijava | Uloga |
|---|---|---|
| Staša | `stasa@magacin.local` | admin |
| Danijela | `danijela@magacin.local` | ns |
| skripta na sajtu | `sajt@magacin.local` | site (samo šalje spisak sa sajta, vidi `sajt/README.md`) |

To nisu prave e-mail adrese, služe samo za prijavu. Lozinku svako menja u programu (gore desno: **Promeni lozinku**).
Ako neko zaboravi lozinku: Supabase → Authentication → Users → korisnik → postavi novu lozinku.

## Dodavanje korisnika
1. Supabase → Authentication → Users → **Add user** → e-mail + lozinka, uključi „Auto Confirm User".
2. SQL Editor:
```sql
insert into public.profiles (user_id, role, name)
select id, 'ns', 'Danijela' from auth.users where email = 'EMAIL@PRIMER.RS';   -- za Stašu: 'admin', 'Staša'
```
Nalog bez reda u `profiles` ne vidi ništa.

Preporuka: Authentication → Sign In / Providers → isključi **Allow new users to sign up**, da niko ne može sam da napravi nalog.
