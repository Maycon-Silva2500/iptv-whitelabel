# Projeto: Aplicativo IPTV Multiplataforma White-Label

## Contexto e Arquitetura
Este repositório segue uma arquitetura **Monorepo Modular** em TypeScript + React com adaptadores nativos por plataforma:
- `config/brand.config.ts`: Configuração de marca própria (nome, logotipo vetorial, paleta de cores, tipografia).
- `packages/core`: Núcleo puro TypeScript (Cliente Xtream Codes oficial, modelos, armazenamento seguro AES-GCM/Keystore, estado).
- `packages/ui`: Interface compartilhada React com Safe Area (5% overscan), escalonamento fluido (720p a 4K, 32" a 85") e navegação D-Pad.
- `packages/player-engine`: Abstração de reprodução (`WebHlsAdapter`, `TizenAvPlayAdapter`, `AndroidBridgeAdapter`).
- `apps/web-tv`: Aplicação web/PWA e base de visualização.
- `apps/android-tv`: Projeto Android TV / Google TV / Fire TV (Kotlin + Media3/ExoPlayer).
- `apps/tizen`: Empacotamento Samsung Tizen (.wgt + AVPlay).
- `apps/webos`: Empacotamento LG webOS (.ipk).

## Regras Obrigatórias de Desenvolvimento
1. **Zero funcionalidades falsas:** Nunca simular reprodução de vídeo ou inventar endpoints Xtream Codes.
2. **Endpoints oficiais Xtream Codes:** Usar apenas `player_api.php` (`get_live_categories`, `get_live_streams`, `get_vod_categories`, `get_vod_streams`, `get_vod_info`, `get_series_categories`, `get_series`, `get_series_info`, `get_short_epg`).
3. **Segurança:** Nunca gravar senhas ou URLs com credenciais em `console.log`, analytics ou mensagens de erro.
4. **Responsividade TV:** Nunca usar pixels fixos rígidos para layout principal; respeitar `--safe-area-x` e `--safe-area-y` e tamanhos legíveis à distância.
5. **Controle Remoto:** Toda ação principal deve ser navegável via setas direcionais, OK (Enter) e Voltar (Escape/Backspace).

## Cronograma de Etapas
- [x] ETAPA 1: Planejamento, arquitetura e análise de custos
- [x] ETAPA 2: Estrutura inicial e identidade visual configurável
- [x] ETAPA 3: Integração Xtream Codes (`packages/core`)
- [x] ETAPA 4: Desenvolvimento do Player Profissional (`packages/player-engine`)
- [x] ETAPA 5: Telas de Canais ao Vivo, Filmes, Séries e EPG
- [x] ETAPA 6: Engine completa de Controle Remoto (D-Pad) e Responsividade
- [x] ETAPA 7: Versão Android TV e Fire TV (Kotlin + Media3)
- [x] ETAPA 8: Versão Samsung Tizen (AVPlay)
- [x] ETAPA 9: Versão LG webOS
- [x] ETAPA 10: Testes automatizados, otimização de memória e distribuição
