# E-Service AS koduleht

Päris töötav koduleht, mis on ehitatud artefakti „E-Service AS koduleht · prototüüp“ põhjal.
Kujundus, tekstid, päringuvormi harud ja suunamisreeglid on prototüübist üle võetud.
Prototüübi brauserisimulatsioonid on asendatud päris serveri, andmebaasi ja e-postiga.

## Käivitamine

```
npm install
cp .env.example .env     # täida vähemalt ADMIN_PASSWORD, PUBLIC_URL ja SMTP_*
npm start                # http://localhost:3000
npm test                 # testid
npm run lint
```

Vaja on Node.js 22.9 või uuemat. Andmebaas on Node'i sisseehitatud SQLite (`node:sqlite`), eraldi andmebaasiserverit pole vaja.

## Mis on prototüübiga võrreldes päriselt olemas

| Prototüübis | Nüüd |
|---|---|
| `#teenus-…` aadressid ühel lehel | Päris URL-id (`/teenused/elektritood`, `/paring/abi` jne), serveris renderdatud. Otsingumootorid näevad sisu, lisatud on sitemap.xml, robots.txt, canonical ja schema.org. Vanad `#`-lingid suunatakse ümber. |
| Päringud ainult brauseri localStorage'is | Päringud salvestatakse andmebaasi (`DATA_DIR/eservice.db`), failid kausta `DATA_DIR/uploads/`. |
| E-posti kanal ühendamata | Päring saadetakse SMTP kaudu otsustustabeli järgi õigele inimesele koos failidega ja koopiatega. Kliendile läheb kinnituskiri. Kui kiri ei lähe, päring ei kao: halduses on „Saada teavitus uuesti“. |
| Suunamine brauseris | Server arvutab saaja ise uuesti; kliendilt tulnud saajat ei usaldata. Vormi kontroll on sama mõlemal pool (`site/data.js`). |
| Haldus ilma sisselogimiseta, kasutaja valik rippmenüüst | Sisselogimine (parool, sessioon, CSRF-kaitse, katsete piirang). Rollid: administraator, teenuse omanik, keeletoimetaja. |
| Teenuslehtede töövoog simuleeritud | Sama töövoog päriselt: omanik muudab → keelekontroll → avaldamine. Avalik leht näitab ainult avaldatud versiooni. Meeldetuletused ja eskalatsioonid saadetakse e-postiga (kord tunnis kontroll, sama teavitus ei lähe topelt). |
| Testpaneel | Halduses: päringute nimekiri ja staatus, otsustustabel, vormi statistika (ilma isikuandmeteta), teavitused, muudatuste logi. |

Lisaks: rämpspäringute kaitse (peidetud väli ja IP-põhine piirang), failitüüpide ja -suuruste piirang (5 faili, igaüks kuni 10 MB),
turvapäised (CSP jne), päringute automaatne kustutamine pärast säilitusaega (vaikimisi 24 kuud, muudetav seadetes) ja privaatsusleht.


## Uuendus: prototüübi teine versioon (detsember 2026)

Prototüübi uued osad on nüüd päriselt olemas:

| Prototüübis | Päris lehel |
|---|---|
| Uus avaleht (pealkiri „Kindel ühendus igas lahenduses“, numbririba, kiirvaliku kaardid, klientide kaardid) | Sama kujundus; kliendi nimel hõljudes näidatakse selle kliendi avaldatud referentsi. |
| Uued teenused: Rikketööd 24/7, Tuuleparkide hooldus; Projekteerimine esimesena | Lisatud koos vormiküsimuste ja suunamisega. Olemasolev andmebaas uueneb käivitamisel ise. |
| Teenuse leht vastab kuuele küsimusele (sh „mida me ei tee“, kestus, referentsid) | Uued väljad halduse toimetis. Halduses näidatakse, kas mall on täidetud. |
| Vorm: tellija tüüp, ühe valikuga samm liigub ise edasi, telefon kohustuslik, ettevõtte nimi kohustuslik ettevõttel | Sama nii brauseris kui serveri kontrollis. |
| Ingliskeelne versioon | `/en`, `/en/services/...`, `/en/about`, `/en/contact`, `/en/quote`. Tõlge on halduses iga teenuse lehel; eestikeelse lehe muutmisel märgitakse muutunud väljad ja (kui `ANTHROPIC_API_KEY` on seadistatud) tõlgitakse automaatselt. Avaldab turundus. |
| Karjäär: töökuulutused ja kandideerimisvorm (CV, video, videolink) | Kuulutused halduses (personalijuht). Kandideerimine salvestub, CV läheb e-postiga `cv@eservice.ee`-le, kandidaat saab kinnituse. Nõusolekuta kandideerimised kustuvad 6 kuu pärast. |
| Referentsid: projektijuht → müük (kliendi luba) → turundus (avaldab 2 nädalaga) | Sama töövoog halduses koos fotodega. Avalik leht `/tehtud-tood` ja iga referentsi oma leht. |
| Pädevused ja sertifikaadid, Ohutus ja kvaliteet | Uued lehed. Dokumendid laeb üles turundus; aegunud dokument kaob lehelt ise. |
| Pildipank | Pildid halduses. Avalehe pildikohtadele saab panna ainult pildi, millel on kasutusõigus, nõusolek ja alt-tekst. |
| Rollid: turundus (kinnitaja), personalijuht, projektijuht, müügijuht | Lisatud. Kasutajaid ja omanikke haldab peaadministraator lehel „Omanikud ja kasutajad“. |
| Teekondade eesmärgid (kõne 24/7, dokumendi allalaadimine jne) | Halduse „Statistika“; isikuandmeid ei salvestata. |
| AI-dele loetavus | Lisaks varasemale: `llms.txt`, ET/EN hreflang, teenustel FAQ ja Service andmed, töökuulutustel JobPosting. |

**Prototüübi näidisreferentse päris lehele ei pandud.** Need olid prototüübis märgitud „Näidisandmed“ (nt Coop, Elektrilevi koos väljamõeldud mahtudega). Päris lehel ilmuvad ainult referentsid, mis on läbinud töövoo ja millel on kliendi luba.

Uued keskkonnamuutujad: `HR_EMAIL`, `ANTHROPIC_API_KEY` (valikuline, masintõlkeks), vt `.env.example`.

## Päringuassistent (vestlusbot)

Üldpäringu lehel (`/paring`, `/en/quote`) avaneb esmalt vestlus: klient kirjeldab vajadust oma sõnadega, assistent (Claude API) valib teenuse ja küsib ainult puuduva info. Valmis kavand näidatakse kokkuvõttena; klient lisab kontaktandmed ja failid ning vajutab „Saada päring“. „Täida hoopis vorm“ avab tavalise vormi. Teenuse lehelt tulles (`/paring/<teenus>`) avaneb otse vorm.

- Töötab ainult, kui `ANTHROPIC_API_KEY` on seatud (`CHATBOT=false` lülitab välja). Mudel `CHAT_MODEL` (vaikimisi `claude-opus-5-5`).
- Turvalisus: mudelil pole ligipääsu andmebaasile, e-postile ega failidele. Tema ainus tööriist kontrollib kavandit samade reeglitega nagu vorm (`site/data.js`). Päring salvestub ainult kliendi nupuvajutusega tavalise `/api/paringud` kaudu (sama kontroll, IP-piirang, failide sisu- ja viirusekontroll). Kontaktandmeid ja faile mudelile ei saadeta. Vestluse ajalugu hoitakse serveri mälus (30 min), klient saadab ainult uue sõnumi. Vastus näidatakse tekstina, mitte HTML-ina.
- Piirangud: sõnum kuni 1000 märki, `CHAT_MAX_TURNS` sõnumit vestluses, `CHAT_RATE_LIMIT` sõnumit IP kohta 15 min, `CHAT_DAILY_MAX` API-päringut ööpäevas (kulu ülempiir). Halduses on päringu alguseks „päringuassistent“.
- Andmekaitse: kliendi vestlussõnumid lähevad Anthropicule töötlemiseks. Privaatsustingimustesse tuleb enne avalikustamist lisada vastav lõik.

## Haldus

Aadress `/haldus`. Esimene kasutaja on `admin`; parool tuleb `ADMIN_PASSWORD`-ist või genereeritakse käivitamisel faili `DATA_DIR/admin-esmane-parool.txt` (õigused 600; fail kustutatakse, kui admin parooli muudab). Parooli muutmine logib kasutaja teistes seadmetes välja.
Teistele kasutajatele (teenuste omanikud, keeletoimetaja) määrab parooli administraator lehel **Seaded → Kasutajad**.

### Sisselogimine Microsofti kontoga (Entra ID)

Kui `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` ja `ENTRA_CLIENT_SECRET` on seadistatud, logivad kasutajad sisse oma E-Service Microsofti kontoga (OpenID Connect, autoriseerimiskood + PKCE, ainult oma rentnik). MFA ja muud tingimused tulevad Entrast.

- Sisse pääseb ainult kasutaja, kelle e-post on lehel **Omanikud ja kasutajad** kirjas. Esimesel sisselogimisel seotakse Entra konto (objekti-ID) selle kasutajaga; edaspidi tuvastatakse kasutaja objekti-ID järgi. E-posti muutmine tühistab sidumise.
- Roll tuleb endiselt halduse kasutajate tabelist, mitte Entrast.
- Parooliga saab vaikimisi sisse logida ainult varukonto `admin` (`LOCAL_LOGIN=admin`), et Entra rikke korral haldusesse pääseda. `LOCAL_LOGIN=all` lubab kõigi paroolid, `off` lülitab paroolid välja.

**Azure portaalis (entra.microsoft.com):**
1. *Identity → Applications → App registrations → New registration*. Nimi nt „Koduleht haldus“, *Supported account types*: **Accounts in this organizational directory only (Single tenant)**.
2. *Redirect URI*: platvorm **Web**, aadress `https://<PUBLIC_URL>/haldus/entra/callback` (testkeskkonnale lisa oma aadress *Authentication* lehel).
3. *Overview* lehelt kopeeri **Application (client) ID** → `ENTRA_CLIENT_ID` ja **Directory (tenant) ID** → `ENTRA_TENANT_ID`.
4. *Certificates & secrets → New client secret* (nt 24 kuud), kopeeri **Value** → `ENTRA_CLIENT_SECRET`. Pane kalendrisse aegumise meeldetuletus.
5. *API permissions*: vaikimisi `User.Read` piisab (kasutatakse ainult `openid profile email`).
6. Soovitatav: *Enterprise applications → Koduleht haldus → Properties → Assignment required = Yes* ja *Users and groups* alla ainult halduse kasutajad.

- Administraator näeb kõiki päringuid. Teised kasutajad näevad päringuid, mille saaja või koopia saaja on nende e-posti aadress.
- Päringu kustutamine on ainult administraatoril.

## Enne avalikustamist tuleb ettevõttes kinnitada

Need andmed on prototüübist ja olid seal märgitud **pakutuks**:

1. **Päringute saajad ja suunamisreeglid** (`RECIPIENTS` ja `FLOW` failis `site/data.js`): kas õiged inimesed ja aadressid (nt `solar@`, `autolaadijad@` on olemas?).
2. **„Sageli tellitakse koos“** seosed (muudetavad halduses teenuse lehel).
3. **Kontaktisikud, telefonid ja numbrid** (150+ töötajat, 350+ objekti, 15 mln € käive).
4. **Privaatsustingimuste** tekst lehel `/privaatsus` (`site/render.js`, `pagePrivacy`) peaks üle vaatama andmekaitse eest vastutaja.
5. **Klientide logode loetelu** (avaleht ja „Tehtud tööd“): kas nimesid tohib avalikult kasutada.

## Serverisse paigaldamine

- Käivita `npm start` protsessihalduriga (systemd, pm2 või Docker) ja pane ette pöördproksi (nginx/Caddy) HTTPS-iga. Sea `NODE_ENV=production`, `TRUST_PROXY` ja `PUBLIC_URL`.
- `TRUST_PROXY` = proksite arv rakenduse ees: `true` või `1` (ainult nginx/Apache), `2` (nt Cloudflare + nginx). Vale väärtus rikub IP-piirangud: puudub → kõik külastajad paistavad proksi IP-na (sisselogimise blokk kõigile), liiga suur → X-Forwarded-For päisega saab piirangust mööda. Proksi peab X-Forwarded-For päise **üle kirjutama või lisama**, mitte kliendi oma edasi saatma.
- `PUBLIC_URL` on kohustuslik: ilma selleta kasutatakse sitemapis/robots.txt-s Host-päist (ainult puhas hostinimi; `ALLOWED_HOSTS` piirab lubatud nimed).
- Viirusekontroll: paigalda ClamAV (`clamav-daemon`) ja sea `CLAMAV_HOST`/`CLAMAV_PORT` või `CLAMAV_SOCKET`. Siis kontrollitakse kõik üleslaaditud failid; kui ClamAV ei vasta, lükatakse failid tagasi. Ilma selleta kontrollitakse ainult, kas faili sisu vastab laiendile.
- Töötajate e-kirjale lisatakse manusena ainult PDF, pildid, DWG/DXF ja TXT. Office- ja ZIP-failid on halduses (kirjas on nende nimed ja link). `MAIL_ATTACH_EXT` muudab nimekirja, `MAIL_ATTACH_EXT=all` taastab vana käitumise.
- **Varunda kausta `DATA_DIR`** (andmebaas ja üleslaaditud failid).
- Testkeskkonnas sea `MAIL_REDIRECT_TO`, et kirjad ei läheks päris saajatele.

## Failid

```
server.js              rakendus, turvapäised, ajastatud tööd
site/data.js           teenused, vormi küsimused, otsustustabel, kontroll (server + brauser)
site/render.js         avalike lehtede HTML
site/admin-views.js    halduse HTML
site/inquiries.js      päringute salvestamine, failid, e-post
site/files.js          üleslaadimised, sisu kontroll (laiend vs sisu), manuste reegel
site/antivirus.js      valikuline ClamAV kontroll (clamd INSTREAM)
site/cms.js            kasutajad, sessioonid, teenuslehtede töövoog, meeldetuletused
site/db.js, mailer.js  andmebaas ja SMTP
routes/pages.js        avalikud lehed, sitemap, robots
routes/api.js          POST /api/paringud, /api/funnel
routes/admin.js        /haldus
public/                CSS, brauseri JS, pildid
tests/site.test.js     testid
```
