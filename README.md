# TuneVault

Servidor Express para o TuneVault com proxies do Yewtu.be e Spotify.

## Configuracao

1. Copie `.env.example` para `.env` e preencha as variaveis:

```
PORT=3008
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SPOTIFY_CLIENT_ID=seu_client_id
SPOTIFY_CLIENT_SECRET=seu_client_secret
API_KEY=uma_chave_secreta
```

2. Instale as dependencias:

```
npm install
```

3. Inicie o servidor:

```
npm start
```

## Uso

- `GET /yewtube?url=QUERY`
- `GET /spotify-token` com header `x-api-key: <API_KEY>`
