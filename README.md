# Hoitokohteet

Karttasovellus pihojen hoitosopimuksille. Tämä julkinen kopio on tarkoitettu Render-käyttöön: kohteet ja työntekijät ladataan tietokantaan ajossa, eikä repossa ole oikeita kohteita, nimiä tai tunnisteita.

## Käynnistys

```bash
npm install
npm run dev
```

Tuotantoversio:

```bash
npm run typecheck
npm test
npm run build
npm start
```

Renderissä `npm start` kuuntelee osoitetta `0.0.0.0` ja porttia `PORT` (oletus `10000`).

## Käyttöoikeus

Kun `RENDER=true` tai `HOITO_LINK_ONLY=1`, sovellus ei käytä Cursor- tai kehityskirjautumista. Kartta ja rajapinnat aukeavat vain henkilökohtaisella työntekijälinkillä tai omistajan admin-linkillä `?k=`. Ilman tunnistetta juurisivu näyttää vain viestin, että sisältö aukeaa henkilökohtaisella linkillä.

Ylläpito (työntekijät, linkkien uusinta, kaikki kirjaukset) vaatii admin-tunnisteen.

## Käyttöönotto Renderissä

1. Luo Blueprint tästä repossa olevasta `render.yaml`-tiedostosta. Älä julkaise palvelua tästä tehtävästä.
2. Odota, että web-palvelu ja Postgres ovat käynnissä.
3. Hae `HOITO_BOOTSTRAP_SECRET` Render-hallinnasta.
4. Kutsu kertaluonteinen bootstrap:

```http
POST /api/bootstrap
Content-Type: application/json
x-bootstrap-secret: <HOITO_BOOTSTRAP_SECRET>

{
  "baseUrl": "https://<palvelu>.onrender.com",
  "sites": [
    {
      "id": "demo-piha-1",
      "name": "Demo-piha 1",
      "address": "Esimerkkikatu 1",
      "district": "Demo",
      "latitude": 61.5,
      "longitude": 23.76,
      "contractHours": 40
    }
  ],
  "employees": [
    { "slug": "demo-a", "name": "Demo Työntekijä" }
  ]
}
```

Vastaus sisältää admin-linkin ja työntekijälinkit kerran. Tietokantaan tallennetaan vain tiivisteet. `HOITO_BOOTSTRAP_SECRET`-arvoa ei saa laittaa repositorioon.

## Terveys

`GET /api/health` palauttaa `{ "ok": true }` ilman kartta- tai henkilötietoja.
