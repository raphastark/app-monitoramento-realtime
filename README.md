# Monitoramento Novacap

Painel React/Vite com mapa Leaflet e consulta de GPS da Novacap pela API da GPSConecta/CCO Mobility. A função `/api/sppo` na Vercel mantém o token no servidor e entrega somente os campos usados no mapa.

O mapa-base usa tiles públicos do OpenStreetMap, com atribuição. O endereço Carto herdado retornava imagens de erro pedindo uma chave de API. Para tráfego elevado, configure um provedor de tiles adequado à carga, respeitando a [política do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).

## Configuração na Vercel

1. Em **Settings → Environment Variables** do projeto `app-monitoramento-realtime`, crie `NOVACAP_GPS_TOKEN` como **Secret/Sensitive**, inicialmente em **Preview**, restrito à branch de integração.
2. Cole apenas o token completo de 64 letras maiúsculas e números, sem `Bearer`, aspas ou asteriscos. A credencial mascarada não permite autenticação. Nunca crie uma variável `VITE_` com esse valor.
3. Faça um novo deployment da branch após salvar a variável. Variáveis novas não chegam a deployments anteriores.
4. Abra o preview autenticado, confirme as posições e compare veículo, serviço, velocidade e horário com a fornecedora.
5. Para ativar em produção após revisão, configure o segredo em **Production** e publique a versão revisada.

O painel é um serviço de utilidade pública: posições, linhas e os campos cadastrais permitidos são públicos por decisão do responsável (28/11/2026), como no painel da SMTR e em aplicativos como o Moovit. O domínio de produção fica aberto de propósito; a proteção padrão da Vercel exige login apenas em previews e URLs de deploy. O proxy existe para proteger a credencial da GPSConecta, que nunca chega ao navegador. A resposta usa `private, no-store`, para nenhum cache servir posições antigas, e não habilita CORS aberto.

## Funcionamento

- O navegador consulta `/api/sppo` ao abrir e repete 60 segundos após cada tentativa, sem sobreposição; nenhuma chamada BRT é feita pela interface.
- O servidor consulta `GET https://apiproducao.ccomobility.com.br/api/v1/GpsRioonibus`, usando `Authorization: Bearer …`, `empresa=421` e os últimos cinco minutos em ISO 8601 UTC (`Z`). O navegador não define a empresa, o endereço ou o intervalo.
- O intervalo da fornecedora seleciona por `datetime_envio`. Para mostrar a última posição real, o adaptador deduplica por `id_veiculo` e escolhe o maior `datetime`, mesmo se um ponto antigo chegar depois.
- Pontos sem identificação/coordenadas válidas, mais antigos que cinco minutos ou mais de um minuto no futuro são descartados. Velocidade `null` e serviço vazio aparecem como “—”, sem inventar valores; velocidade zero continua sendo `0 km/h`.
- A credencial já restringe a consulta à Novacap. Não se aplica mais o filtro por prefixos `B51`/`C51`, que poderia ocultar identificadores válidos. O recorte geográfico do Rio existente no painel foi preservado.
- A API tem timeout total de 15 segundos. Em HTTP 413, o servidor divide o intervalo, com limite mínimo de divisão, sem perder as fronteiras; outros erros aguardam o próximo ciclo. O limite de requisições da fornecedora não foi informado no manual e deve ser confirmado antes de aumentar a frequência ou o número de usuários.
- Em falhas, o painel exibe um aviso e mantém somente posições ainda recentes, removendo as vencidas a cada dez segundos. O selo do GPS no cabeçalho mostra a hora da última consulta bem-sucedida e fica vermelho quando a fonte cai; cada popup mostra a hora efetiva do GPS em Brasília.
- Chassi, ano, carroceria e tipo de veículo são enriquecidos pelo cadastro fixo descrito abaixo. `route_id`, `trip_id`, `shape_id`, sentido e direção são reservados na API GPS e não permitem inferir itinerário/viagem.

## Cadastro fixo da frota

`NOVACAP_FLEET_JSON` contém um recorte da planilha de frota da SMTR, armazenado como **Sensitive** na Vercel, só em **Production**: os previews mostram o cadastro como indisponível. A planilha e o JSON real não entram no repositório nem no bundle do navegador. O servidor retorna apenas os campos permitidos dos veículos que têm posição atual; placa, permissão e licenciamento ficam de fora.

O cadastro é fixo e deve ser atualizado somente quando a composição ou os dados da frota mudarem. O app não lê o Google Sheets e não há sincronização periódica com o Drive: atualizar a planilha não muda o painel. Para levar a mudança ao app, gere o JSON de novo a partir da planilha, substitua a variável e faça um novo deployment de produção. O campo `referenceDate` identifica a data do cadastro; não é um horário de GPS e não define se um veículo está operando.

O painel separa **frota cadastrada** de **veículos no mapa**, que dependem de GPS válido com até cinco minutos e do recorte geográfico herdado, incluindo exclusão de áreas de garagem. Ausência no mapa não significa exclusão da frota nem prova de que o veículo esteja fora de operação. A integração com a fornecedora de redundância Zirix fica para uma etapa futura; nenhuma consulta a ela é feita nesta versão.

Exemplo inteiramente fictício da estrutura:

```json
{
  "version": 1,
  "referenceDate": "2026-11-24",
  "emissionStandard": "Euro VI",
  "vehicles": [{
    "id": "VEICULO-EXEMPLO",
    "nome_chassi": "MODELO EXEMPLO EURO VI",
    "ano_fabricacao": "2025",
    "carroceria": "FABRICANTE EXEMPLO",
    "tipo_veiculo": "Ônibus urbano"
  }]
}
```

O vínculo usa o identificador completo do veículo, normalizando somente espaços nas pontas e caixa. Prefixos B/C não são removidos. IDs duplicados invalidam o cadastro para evitar associações arbitrárias. Sem correspondência ou com configuração ausente/inválida, o GPS continua funcionando e o painel sinaliza a indisponibilidade cadastral.

O padrão **Euro VI para toda a frota** é uma correção informada pelo responsável pela Novacap em 28/11/2026. A configuração registra essa correção; quando `emissionStandard` é `Euro VI`, o adaptador também corrige a indicação `EURO V` no nome do chassi, preservando o restante do modelo. A planilha de origem não é alterada. Placa, permissão, status de licenciamento e demais colunas não são devolvidas por esta integração.

## Desenvolvimento e validação

Use Node.js 24 (mesma versão configurada no projeto Vercel).

```sh
npm ci
npm test
npm run lint
npm run build
```

`npm run dev` executa apenas o frontend Vite; não executa a função de `/api/sppo`. Para a integração completa local, use a CLI Vercel autenticada:

```sh
vercel link --project app-monitoramento-realtime --scope raphastarks-projects
vercel dev
```

Configure uma credencial de desenvolvimento no ambiente **Development** ou no arquivo `.env.local` ignorado pelo Git. Secrets de Preview/Production não devem ser copiados para o repositório. `.env.example` contém somente o nome da variável.

Os testes automatizados usam dados e credenciais sintéticos, sem acessar a fornecedora. Cobrem normalização, duplicação, dados ausentes, atrasos, janelas UTC, HTTP 413, erros, timeout, isolamento do token, vínculo cadastral, correção Euro VI e limitação dos campos retornados. A validação de autenticação, latência e frota real exige um preview com a credencial completa.

O Docker/nginx e o workflow Kubernetes herdados não executam as funções serverless. Esta integração usa a hospedagem Vercel do fork.

## Origem

Derivado de [RJ-SMTR/app-monitoramento-realtime](https://github.com/RJ-SMTR/app-monitoramento-realtime). Em 28/11/2026, o repositório original estava público e seu coletor utilizava `https://its.mobilidade.rio/v1/geolocalizacao/veiculos`, por minuto e com paginação. Este fork usa a fonte privada da Novacap para as posições, conforme o manual de integração fornecido pelo responsável. O PDF e a credencial não fazem parte do repositório.
