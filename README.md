# Stasa Magacin

Program (Windows i Linux/SteamOS) za praćenje stanja robe (stasa.rs): **Magacin** (ono što je na sajtu), **Shop NBGD** i **Shop Novi Sad**, plus poseban ekran **Belo stanje firme** po šiframa (količina, nabavna i prodajna cena, zbirovi kao u knjigovodstvenom izveštaju, štampa i PDF).

## Instalacija na Windows
Preuzmi `Stasa-Magacin-Setup-x.y.z.exe` (GitHub → Actions → „Instalacije (Windows i Linux)" → poslednje pokretanje → Artifacts)
i pokreni ga. Program se instalira bez administratorske lozinke, i dobija ikonicu na desktopu i u Start meniju.

Windows može prvi put da prikaže „Windows protected your PC" (program nije digitalno potpisan):
klikni **More info → Run anyway**.

## Instalacija na SteamOS (Steam Deck) i drugi Linux
1. Pređi u **Desktop Mode** (Steam dugme → Power → Switch to Desktop).
2. Preuzmi `Stasa-Magacin-x.y.z-x86_64.AppImage` (isto mesto kao gore, artifact „Stasa-Magacin-Linux-AppImage")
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
- `app/` – sam ekran (HTML), spisak proizvoda (`products.json`, export sa sajta 20.11.2026; količine su izmišljene) i lokalni fontovi
- `electron/` – Windows omotač: čuvanje u fajl, rezervne kopije
- `build/icon.png` – ikonica
- `.github/workflows/build.yml` – pravi `.exe` (Windows) i `.AppImage` (Linux/SteamOS) na svaki push

## Razvoj
```
npm install
npm start           # pokreće program
npm run dist:win    # pravi Windows instalaciju (na Windows računaru)
npm run dist:linux  # pravi Linux AppImage
```
Isti `app/index.html` radi i u običnom pregledaču (tada čuva u pregledaču, kao demo).
