# Stasa Magacin

Program (Windows i Linux/SteamOS) za praćenje stanja robe (stasa.rs): **Magacin** (ono što je na sajtu), **Shop NBGD** i **Shop Novi Sad**, plus poseban ekran **Stanje** (stanje firme) po šiframa (količina, nabavna i prodajna cena, zbirovi kao u knjigovodstvenom izveštaju, štampa i PDF).


## Nalozi i Shop Novi Sad
Program traži prijavu (e-mail + lozinka). Prva prijava traži internet, posle program radi i bez njega.
- **Staša (admin)** vidi sve: Proizvodi, Shop NS, Stanje, Istorija. Kolona Shop Novi Sad i ekran Shop NS su
  zajednički sa Novim Sadom, uživo.
- **Danijela (ns)** vidi samo ekran Shop NS: artikle, količine, prodajne cene, statistiku i poslednje promene.
  Može da skida prodato, dodaje robu i nove artikle. Ne može da menja cene niti da briše.
- Statistika za NS: vrednost robe na stanju (količina × prodajna cena), komada, prodato danas i ovog meseca
  (prodato = klik na −).
- Bez interneta promene čekaju na računaru (u zaglavlju piše koliko) i šalju se same kad se veza vrati.

Magacin, Shop NBGD i Stanje su samo na Stašinom računaru. Baza i dodavanje naloga: `supabase/README.md`.

## Sajt stasa.rs (program je glavni izvor količina)
Kolona **Magacin** = stanje na sajtu, a menja se u programu. Kartica **Sajt** (samo kod Staše, samo u programu za računar):
1. Veza sa sajtom je automatska: ključ za WooCommerce REST API se jednom upiše u bazu (`supabase/README.md`, odeljak
   „Ključ za sajt“), a program ga preuzme kad se Staša prijavi. Staša ništa ne upisuje.
2. **Preuzmi sa sajta** (sajt → program): program povuče stanje sa sajta i pokaže proizvode gde se Magacin razlikuje.
   Ti označiš koje Magacin preuzima sa sajta (ili „Označi sve“), pa „Preuzmi u Magacin“. Može da se poništi.
   Isto za jedan proizvod: dugme „Preuzmi sa sajta“ u redu, filter „Druga količina“.
3. Kad završiš izmene: **Ažuriraj sajt** (program → sajt). Program odmah povuče trenutno stanje sa sajta i pokaže pregled:
   - *Nova količina na sajtu*: sajt dobija broj iz Magacina (označeno).
   - *Na sajtu se promenilo od poslednjeg slanja*: npr. prodato preko sajta. „Uračunaj u Magacin“ skida to iz Magacina;
     nije označeno, da se prodaja ne prepiše slučajno.
   - *Sajt ne prati količinu*: ovde sajt zna samo „ima/nema“. Označeni počinju da prate tačnu količinu.
4. **Pošalji na sajt**. Pre slanja program još jednom pita sajt za stanje; ako se nešto promenilo posle pregleda
   (stigla porudžbina), taj proizvod se ne dira i piše u rezultatu. Šalju se samo količine, cene ne.

## Popis (papir → AI → CSV)
Dugme **Popis** na ekranu Proizvodi:
1. Izaberi lokaciju (Magacin ili Shop NBGD) i proizvode (sve ili jedan brend), pa **Odštampaj popisnu listu**:
   broj, naziv i prazna kolona Količina.
2. Upiši izbrojano olovkom, slikaj listu i pošalji slike AI-ju (ChatGPT, Claude) sa **uputstvom za AI**
   (dugme ga kopira). AI vrati CSV `br;proizvod;kolicina`. Umesto štampe iz programa može i
   **preuzmi praznu listu za Excel** (.xlsx: Br., Proizvod, Opis, Količina; podešena štampa): odštampa se ili popuni direktno.
3. Ubaci popunjen Excel ili CSV (fajl ili nalepi tekst) → pregled: promene, prazna polja (preskočena), i redovi za proveru
   (nepročitan broj „?“, nepostojeći broj, naziv koji ne odgovara broju, ponovljen red). Upisuje se tek na
   **Upiši u …**, i može da se poništi. Br. je stalni broj proizvoda u programu, pa ista lista važi i sledeći put.

## Instalacija na Windows
Preuzmi `Stasa-Magacin-Setup-x.y.z.exe` sa GitHub-a: Releases → poslednja verzija. Pokreni ga. Program se instalira bez administratorske lozinke, i dobija ikonicu na desktopu i u Start meniju. Posle prve instalacije program se sam ažurira (pri pokretanju proveri da li ima nova verzija, preuzme je i ponudi „Restartuj“).

Windows može prvi put da prikaže „Windows protected your PC" (program nije digitalno potpisan):
klikni **More info → Run anyway**.

## Instalacija na SteamOS (Steam Deck) i drugi Linux
1. Pređi u **Desktop Mode** (Steam dugme → Power → Switch to Desktop).
2. Preuzmi `Stasa-Magacin-x.y.z-x86_64.AppImage` (GitHub → Releases → poslednja verzija; kasnije se sam ažurira)
   i premesti ga u npr. `~/Applications`.
3. Desni klik na fajl → **Properties → Permissions → Is executable** (ili u terminalu `chmod +x Stasa-Magacin-*.AppImage`).
4. Dupli klik i program radi. Ništa se ne instalira u sistem, pa ga SteamOS ažuriranja ne diraju.
5. (Opciono) Da se pokreće i iz Gaming Mode: u Steam-u u Desktop Mode **Games → Add a Non-Steam Game** → izaberi AppImage.

Na Linuxu su podaci u `~/.config/Stasa Magacin/` (isti raspored kao ispod). Taj folder je u home-u, pa ga
SteamOS ažuriranja ne brišu.

## Gde su podaci (Windows)
- `%APPDATA%\Stasa Magacin\magacin.json` – trenutno stanje (čuva se samo posle svake promene)
- `%APPDATA%\Stasa Magacin\rezervne-kopije\` – jedna kopija dnevno, čuva se poslednjih 30 dana
- Dugme **Sačuvaj kopiju…** u programu snima kopiju gde god hoćeš (npr. na USB)
- Dugme **Vrati iz kopije…** vraća stanje iz bilo koje kopije (i to može da se poništi)
- Ako se glavni fajl ošteti (npr. nestanak struje), program sam učitava najnoviju ispravnu kopiju;
  oštećeni fajl se ne briše nego ostaje sa strane kao `magacin.json.ostecen-…`
- Deinstalacija **ne briše** podatke.

## Sadržaj
- `app/` – sam ekran (HTML), spisak proizvoda (`products.json`, export sa sajta 20.11.2026, usklađen sa izvozom od 8.12.2026 pri prvom pokretanju; sve količine kreću od 0, Staša ih upisuje posle popisa) i lokalni fontovi
- `electron/` – Windows omotač: čuvanje u fajl, rezervne kopije, ikonica; `electron/site.js` je veza sa sajtom (WooCommerce REST API)
- `.github/workflows/build.yml` – kad se promeni verzija u `package.json`, pravi `.exe` i `.AppImage` i objavljuje ih u GitHub Releases (odatle se programi sami ažuriraju)

## Razvoj
```
npm install
npm start           # pokreće program
npm run dist:win    # pravi Windows instalaciju (na Windows računaru)
npm run dist:linux  # pravi Linux AppImage
```
Isti `app/index.html` radi i u običnom pregledaču (tada čuva u pregledaču, kao demo).
