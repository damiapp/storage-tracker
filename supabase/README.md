# Baza za Shop Novi Sad (Supabase)

Projekat: `stasa-magacin` (ref `qrbuszrmrwrxmuvipuiv`, region eu-central-1).

Šta je u bazi: samo Shop Novi Sad.
- `ns_items`: artikli u NS (naziv, šifra, kategorija, količina, prodajna cena; `product_ref` = id proizvoda iz Stašinog programa)
- `ns_log`: svaka promena (ko, kad, od-do)
- `profiles`: uloga naloga: `admin` (Staša, vidi sve, menja cene, briše) ili `ns` (Danijela, samo Shop NS, ne menja cene i ne briše)

Sve izmene idu kroz funkcije `ns_adjust`, `ns_set`, `ns_save_item` i `ns_delete_item`. One proveravaju ulogu i pišu istoriju. Direktan upis u tabele nije dozvoljen.
Svaka promena ima svoj `op_id`, pa ista promena ne može da se upiše dvaput kad program ponovo šalje posle prekida veze.

Magacin, Shop NBGD i Belo stanje firme nisu u bazi, nego samo na Stašinom računaru.

## Nalozi
| Ko | Prijava | Uloga |
|---|---|---|
| Staša | `stasa@magacin.local` | admin |
| Danijela | `danijela@magacin.local` | ns |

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

## Ključ za sajt stasa.rs
Program se sam poveže sa sajtom kad se Staša prijavi: ključ za WooCommerce REST API stoji u tabeli `site_config`,
koju čita samo admin (Danijela i neprijavljeni ne vide ništa). Na računaru se čuva šifrovan.

1. Na sajtu: WordPress admin → WooCommerce → Podešavanja → Napredno → REST API → **Dodaj ključ**.
   Opis „Stasa Magacin“, korisnik: administrator, dozvole: **Čitanje/Pisanje**. Kopiraj oba koda (sajt ih pokaže samo jednom).
2. Supabase → SQL Editor → nov upit, zameni kodove i klikni Run:
```sql
insert into public.site_config (url, consumer_key, consumer_secret)
values ('https://stasa.rs', 'ck_OVDE', 'cs_OVDE')
on conflict (id) do update set url = excluded.url, consumer_key = excluded.consumer_key, consumer_secret = excluded.consumer_secret;
```
3. Staša zatvori i ponovo otvori program. U kartici Sajt piše „Povezano sa stasa.rs“.

Promena ključa: isti upit sa novim kodovima. Prekid: `delete from public.site_config;` (i na sajtu opozovi ključ).
Važi od sledećeg pokretanja programa. Ključ se nikad ne upisuje u kod, repo ili instalaciju.
