# Monitoramento Novacap

Painel React/Vite com mapa Leaflet e consulta de GPS da Novacap pela API da GPSConecta/CCO Mobility. A função `/api/sppo` na Vercel mantém o token no servidor e entrega somente os campos usados no mapa.

O mapa-base usa tiles públicos do OpenStreetMap, com atribuição. O endereço Carto herdado retornava imagens de erro pedindo uma chave de API. Para tráfego elevado, configure um provedor de tiles adequado à carga, respeitando a [política do OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).

## Configuração na Vercel

1. Em **Settings → Environment Variables** do projeto `app-monitoramento-realtime`, crie `NOVACAP_GPS_TOKEN` como **Secret/Sensitive**, inicialmente em **Preview**, restrito à branch de integração.
2. Cole apenas o token completo de 64 letras maiúsculas e números, sem `Bearer`, aspas ou asteriscos. A credencial mascarada não permite autenticação. Nunca crie uma variável `VITE_` com esse valor.
3. Faça um novo deployment da branch após salvar a variável. Variáveis novas não chegam a deployments anteriores.
4. Abra o preview autenticado, confirme as posições e compare veículo, serviço, velocidade e horário com a fornecedora.
5. Para ativar em produção após revisão, configure o segredo em **Production** e publique a versão revisada.
6. Para o sentido informado, crie `FLEET_READ_SECRET` como **Sensitive** em **Production** e **Preview**, com a mesma chave de leitura do projeto `coletor-frota`. Ela só vai no cabeçalho da consulta ao coletor, no servidor; nunca crie uma variável `VITE_` com esse valor. Sem ela, o sentido fica só com a estimativa.

O painel é um serviço de utilidade pública: posições, linhas e os campos cadastrais permitidos são públicos por decisão do responsável (28/11/2026), como no painel da SMTR e em aplicativos como o Moovit. O domínio de produção fica aberto de propósito; a proteção padrão da Vercel exige login apenas em previews e URLs de deploy. O proxy existe para proteger a credencial da GPSConecta, que nunca chega ao navegador. A resposta usa `private, no-store`, para o navegador não guardar posições antigas, e não habilita CORS aberto.

## Funcionamento

- Ao abrir ou voltar à aba, o navegador pede `/api/sppo`. O cabeçalho `X-GPS-Proxima-Ms` informa quanto falta para renovar a coleta. Abas ocultas pausam as consultas.
- Na Vercel, o primeiro leitor após 60 segundos solicita a atualização na fila `posicoes-2d`. Sem leitores, não há coleta agendada. A fila deduplica os pedidos e executa um consumidor por vez. O consumidor valida a assinatura e reserva o intervalo antes de chamar a Conecta. A reserva e a resposta pública são compartilhadas pelo Runtime Cache. Mantenha as duas funções na mesma região. Em falha da fila ou do cache, o leitor não acessa a Conecta diretamente.
- Para conferir a carga no Observability, compare as requisições a `/api/sppo` com External APIs filtrado por `apiproducao.ccomobility.com.br`. Os dois domínios usam o mesmo projeto e a mesma coleta. O piloto 3D tem fila e cache próprios.
- O servidor consulta `GET https://apiproducao.ccomobility.com.br/api/v1/GpsRioonibus`, usando `Authorization: Bearer …`, `empresa=421` e os últimos cinco minutos em ISO 8601 UTC (`Z`). O navegador não define a empresa, o endereço ou o intervalo.
- O intervalo da fornecedora seleciona por `datetime_envio`. Para mostrar a última posição real, o adaptador deduplica por `id_veiculo` e escolhe o maior `datetime`, mesmo se um ponto antigo chegar depois.
- Pontos sem identificação/coordenadas válidas, mais antigos que cinco minutos ou mais de um minuto no futuro são descartados. Velocidade `null` aparece como “—”; velocidade zero continua sendo `0 km/h` e, sozinha, não indica garagem.
- Serviço `GARAGEM`, `MANUTENCAO`, `TREINO`, iniciado por `FORA DE OP`, ou explicitamente nulo/vazio fica fora do mapa, da contagem e da lista de linhas. O reconhecimento ignora caixa, acentos e espaços repetidos, seguindo os serviços não operacionais do `monitoramento-frota`. Campo de serviço ausente ou de tipo inválido continua desconhecido (“—”), sem presumir fora de serviço.
- O significado de serviço vazio/nulo como **fora de serviço na API privada da Conecta** foi confirmado pelo responsável da Novacap em 30/11/2026. É uma regra operacional confirmada, não uma garantia escrita no manual: a página 2 do manual apenas informa que o serviço pode vir vazio. Não transfira essa interpretação automaticamente para outro fornecedor.
- A API conserva a posição mais recente e sinaliza `foraServico`; o navegador primeiro atualiza o estado do veículo e depois filtra sua exibição. Assim, uma entrada em garagem substitui a posição anterior em linha e um ponto atrasado não faz o marcador reaparecer. O estado fora de serviço permanece durante falhas ou omissões até vencer a janela de cinco minutos, como as demais posições.
- A credencial já restringe a consulta à Novacap. Não se aplica mais o filtro por prefixos `B51`/`C51`, que poderia ocultar identificadores válidos. O recorte geográfico do Rio existente no painel foi preservado.
- A API tem timeout total de 15 segundos. No mapa público, qualquer erro, inclusive HTTP 413, aguarda a próxima rodada para evitar consultas extras no mesmo minuto. O limite de requisições da fornecedora não foi informado no manual e deve ser confirmado antes de aumentar a frequência ou o número de usuários.
- Em falhas, o painel exibe um aviso e mantém somente posições ainda recentes, removendo as vencidas a cada dez segundos. O selo do GPS no cabeçalho mostra a hora da última consulta bem-sucedida e fica vermelho quando a fonte cai; cada popup mostra a hora efetiva do GPS em Brasília.
- Chassi, ano, carroceria e tipo de veículo são enriquecidos pelo cadastro fixo descrito abaixo. Na API GPS, `route_id`, `trip_id`, `shape_id`, `sentido` e `direcao` são reservados (vazios/nulos): o sentido mostrado no painel vem do gateway da SMTR, conferido com uma estimativa, como descrito em “Itinerário e sentido”.

### Itinerário e sentido

O itinerário de cada linha e variante (SV624, SP265, SN265…) vem do GTFS público da SMTR, em `shared/itinerarios.js`: para cada sentido (`direction_id` 0 = ida, 1 = volta), o **shape regular** usado pela maioria das viagens. Os shapes alternativos (desvio, obras, feira, eventos climáticos, excepcionalidade), que no GTFS trazem o marcador entre colchetes no destino, como `Padre Miguel [desvio_feira]`, servem à apuração do subsídio por segmentos e ficam fora. `shared/itinerariosIndice.js` guarda só linhas e destinos, para o painel; os traçados (~25 KB comprimidos) só são baixados quando alguém pede para ver um itinerário.

- **Sentido do ônibus.** A API privada da Conecta não informa ida/volta; a Conecta publica o sentido no gateway público da SMTR, que o coletor-frota guarda, mas ele chega ao coletor 2 a 3 minutos depois. O servidor junta duas fontes:
  - **Informado:** o `sentido` da Conecta lido de `https://coletor.viacaonovacap.com.br/api/fleet` (contrato `fleet-latest-v1`), só se tiver até seis minutos e for da mesma linha que a Conecta privada dá agora. A leitura é reaproveitada por 30 segundos entre acessos.
  - **Estimado:** com os pontos do mesmo veículo e da mesma linha na janela de cinco minutos, o veículo precisa estar a até 60 m do traçado e avançar ao longo dele (80 m ou mais). Parado em rua usada pelos dois sentidos, fora do traçado ou com evidência contraditória, a estimativa não decide.
  - **Regra:** concordando, vale o sentido; discordando, fica desconhecido (“—”), sem chute; com só uma das fontes, vale a que houver. O informado erra logo depois do retorno no ponto final, pelo atraso; a estimativa erra no terminal, presa à viagem que acabou. Numa hora de coleta (sábado à noite, 05/12/2026), contra o sentido da Conecta no próprio minuto: só a estimativa acertou 86% e errou 2,7% (11,5% sem sentido); a regra acima acertou 95–96% e errou 1,7–2,1% (2,6–2,7% sem sentido), com atraso de 2 a 3 minutos no coletor.

  Com sentido, a pílula ganha uma seta para onde o ônibus segue, e a dica e o popup mostram “Ida, para Castelo”. Sem `FLEET_READ_SECRET`, com o coletor fora do ar ou com resposta inválida, vale só a estimativa; nenhuma falha no sentido derruba o GPS. A Zirix não entra no sentido: ela tira a linha do validador da bilhetagem e demora a trocá-la quando o carro é remanejado para uma variante.
- **Itinerário no mapa.** Escondido por padrão, ao abrir o app e ao selecionar uma linha. Com linha(s) selecionada(s) no filtro, o painel mostra o cartão “Itinerário”: uma linha por vez e o sentido (não mostrar, ida, volta, ida e volta). A ida usa a cor da linha em traço cheio; a volta, azul-escuro tracejado, para não depender só da cor; setas ao longo do traçado indicam o percurso. Tirar a linha do filtro apaga o traçado.
- **Atualização.** O traçado é fixo no código, como dado público, e deve ser refeito quando a SMTR publicar mudança de itinerário ou a Novacap ganhar linha (a linha precisa estar em `LINE_COLORS`). Prefira o feed vigente no BigQuery (`rj-smtr.gtfs`), mais atual que o zip de `https://dados.mobilidade.rio/gtfs/schedule`. Exporte para uma pasta os arquivos `feed_info.txt`, `routes.txt`, `trips.txt` e `shapes.txt` (CSV com os nomes de coluna do GTFS, filtrados pelo `feed_start_date` vigente) e rode `node scripts/itinerarios.mjs <pasta>`. O cartão mostra a data de vigência do feed usado.
- **Correção de nome (371).** O ponto final da 371 é na Praça da República há muito tempo, conforme o responsável da Novacap (05/12/2026). O feed de 05/12/2026 o chama de Praça Tiradentes, mas o shape regular termina no mesmo ponto que a SN624, que o próprio GTFS chama de Praça da República. O gerador corrige apenas o nome da linha e o destino da ida (tabela `CORRECOES` em `scripts/itinerarios.mjs`) e mantém o traçado do GTFS.
- O ponto final da 265 no Castelo fica cerca de 750 m a leste do enquadramento inicial do mapa (`AREA_DAS_LINHAS`), mantido por decisão do responsável (05/12/2026) para a tela larga abrir no zoom 13. O traçado aparece inteiro ao afastar o mapa.

### Garagens G1 e G2

A Novacap utiliza pátios nos dois lados da Estrada Intendente Magalhães. Conforme descrição operacional do responsável em 30/11/2026, os ônibus passam primeiro pela G1 para abastecimento, lavagem e eventual oficina; depois podem estacionar na G1 ou sair à rua, fazer o retorno e entrar na G2. Estar fora do pátio durante essa transferência não significa atendimento de linha.

O filtro por serviço vale em qualquer coordenada: com `GARAGEM`, o veículo permanece oculto também no trecho de rua e no retorno. As áreas de garagem existentes no polígono do Rio são preservadas, sem ampliar a exclusão para a via pública. Um veículo com linha informada dentro do pátio continua oculto; um veículo com linha informada na rua continua visível. Se a API mantiver uma linha durante a manobra, só os dados GPS atuais não permitem distingui-la de atendimento nesse mesmo trecho. Não há bloqueio por velocidade, tempo de parada ou distância arbitrária da garagem, nem integração Jaé nesta alteração.

### ZxBus: referência para uma etapa futura

A documentação da API cliente da Zirix foi revisada em 30/11/2026, sem ativar consultas no realtime. O `POST /zxbus/status` com corpo `[]` retorna o último estado de todos os veículos do escopo, inclusive registros antigos; não é uma janela de posições recentes. Uma futura redundância deve conferir a idade por `EventDate` (último evento GPS), sem substituir esse horário por `UpdateDate` (atualização do registro), e restringir a resposta ao cadastro da frota de ônibus. Os cinco registros auxiliares da amostra fornecida pelo responsável ficam fora desse cadastro.

`IsGarage` informa presença dentro de uma garagem cadastrada; sozinho, não identifica a transferência G1 → G2 pela rua. O manual documenta `EventCode` 30 como fora de operação, 15 como deslocamento (garagem/fora da rota planejada) e 5001 como parada fora de terminal/garagem. Esses estados precisam ser avaliados junto do horário e da operação observada; parada ou linha preenchida não bastam para confirmar atendimento. A Conecta permanece a referência de alocação de linha usada pelos monitoradores. A regra de serviço vazio da Conecta não deve ser aplicada ao `LineNumber` da Zirix sem evidência específica.

## Cadastro fixo da frota

`NOVACAP_FLEET_JSON` contém um recorte da planilha de frota da SMTR, armazenado como **Sensitive** na Vercel, só em **Production**: os previews mostram o cadastro como indisponível. A planilha e o JSON real não entram no repositório nem no bundle do navegador. O servidor retorna apenas os campos permitidos dos veículos que têm posição atual; placa, permissão e licenciamento ficam de fora.

O cadastro é fixo e deve ser atualizado somente quando a composição ou os dados da frota mudarem. O app não lê o Google Sheets e não há sincronização periódica com o Drive: atualizar a planilha não muda o painel. Para levar a mudança ao app, gere o JSON de novo a partir da planilha, substitua a variável e faça um novo deployment de produção. O campo `referenceDate` identifica a data do cadastro; não é um horário de GPS e não define se um veículo está operando.

O painel separa **frota cadastrada** de **veículos no mapa**, que dependem de GPS válido com até cinco minutos, do filtro de serviço e do recorte geográfico herdado, incluindo exclusão de áreas de garagem. Ausência no mapa não significa exclusão da frota nem prova de que o veículo esteja fora de operação. A integração com a fornecedora de redundância Zirix fica para uma etapa futura; nenhuma consulta a ela é feita nesta versão (o coletor-frota traz posições Zirix na mesma resposta, e o app as ignora).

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

A Vercel é o único canal de publicação. Os arquivos Docker, Nginx, Kubernetes e o workflow GKE herdados do projeto original foram removidos.

## Origem

Derivado de [RJ-SMTR/app-monitoramento-realtime](https://github.com/RJ-SMTR/app-monitoramento-realtime). Em 28/11/2026, o repositório original estava público e seu coletor utilizava `https://its.mobilidade.rio/v1/geolocalizacao/veiculos`, por minuto e com paginação. Este fork usa a fonte privada da Novacap para as posições, conforme o manual de integração fornecido pelo responsável. O PDF e a credencial não fazem parte do repositório.
