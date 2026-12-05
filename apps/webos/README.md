# LG webOS TV (.ipk)

## Pré-requisitos
- LG webOS TV CLI (`@webos-tools/cli`) instalado globalmente
- Modo Desenvolvedor ativado na Smart TV LG

## Empacotamento
1. Gere o build web compartilhado na raiz do monorepo:
   ```bash
   npm run build
   ```
2. Empacote o `.ipk`:
   ```bash
   npm --workspace=apps/webos run package:ipk
   ```
3. Instale e execute na Smart TV LG:
   ```bash
   ares-install --device <TV_NAME> out/br.com.suaempresa.iptv_1.0.0_all.ipk
   ares-launch --device <TV_NAME> br.com.suaempresa.iptv
   ```
