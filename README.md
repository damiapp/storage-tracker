# Stasa Magacin

Windows program za praćenje stanja robe u firmi i shopu (stasa.rs).

## Instalacija na Windows
Preuzmi `Stasa-Magacin-Setup-x.y.z.exe` (GitHub → Actions → „Windows instalacija" → poslednje pokretanje → Artifacts)
i pokreni ga. Program se instalira bez administratorske lozinke, i dobija ikonicu na desktopu i u Start meniju.

Windows može prvi put da prikaže „Windows protected your PC" (program nije digitalno potpisan):
klikni **More info → Run anyway**.

## Gde su podaci
- `%APPDATA%\Stasa Magacin\magacin.json` – trenutno stanje (čuva se samo posle svake promene)
- `%APPDATA%\Stasa Magacin\rezervne-kopije\` – jedna kopija dnevno, čuva se poslednjih 30 dana
- Dugme **Sačuvaj kopiju…** u programu snima kopiju gde god hoćeš (npr. na USB)
- Dugme **Vrati iz kopije…** vraća stanje iz bilo koje kopije (i to može da se poništi)
- Ako se glavni fajl ošteti (npr. nestanak struje), program sam učitava najnoviju ispravnu kopiju;
  oštećeni fajl se ne briše nego ostaje sa strane kao `magacin.json.ostecen-…`
- Deinstalacija **ne briše** podatke.

## Sadržaj
- `app/` – sam ekran (HTML), spisak proizvoda (`products.json`, export sa sajta 20.11.2026; količine su izmišljene) i lokalni fontovi
- `electron/` – Windows omotač: čuvanje u fajl, rezervne kopije
- `build/icon.png` – ikonica
- `.github/workflows/windows.yml` – pravi `.exe` instalaciju na svaki push

## Razvoj
```
npm install
npm start           # pokreće program
npm run dist:win    # pravi instalaciju (na Windows računaru)
```
Isti `app/index.html` radi i u običnom pregledaču (tada čuva u pregledaču, kao demo).
