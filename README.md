# TuneVault

Servidor Express do TuneVault. Catálogo: MusicBrainz (principal), Cover Art Archive (capas),
Wikimedia Commons (fotos), com iTunes (capas) e Last.fm (tags) opcionais. Spotify não é necessário.

## Configuração (Node 18+)

1. Copie `.env.example` para `.env` e preencha `CATALOG_CONTACT`.
2. `npm install`
3. `npm start` e abra http://localhost:3008

`npm test` roda os testes offline; `npm run smoke` consulta as APIs reais.

## API

- `GET /api/catalog/search?q=&types=artists,albums,tracks&limit=`
- `GET /api/catalog/artists/:mbid` e `/artists/:mbid/albums`
- `GET /api/catalog/albums/:mbid?edition=`
- `GET /yewtube?url=QUERY`

## Licenças e limites

Uso **não comercial**: o serviço público do MusicBrainz e a API do Last.fm são gratuitos apenas nesse caso,
e os gêneros/tags do MusicBrainz são CC BY-NC-SA. O limite é de 1 requisição/s por IP (o servidor enfileira).
Capas do Cover Art Archive pertencem aos respectivos detentores.
