# Samsung Tizen TV (.wgt + AVPlay)

## Pré-requisitos
- Samsung Tizen Studio com extensão **TV Extensions** instalada
- Certificado Samsung Author + Distributor configurado no `tizen cli`

## Empacotamento
1. Gere o build web compartilhado na raiz do monorepo:
   ```bash
   npm run build
   ```
2. Gere o pacote `.wgt` assinado:
   ```bash
   npm --workspace=apps/tizen run package:wgt
   ```
3. Instale na Smart TV Samsung em Modo Desenvolvedor:
   ```bash
   tizen install -n out/NovaStreamTV.wgt -t <TV_DEVICE_ID>
   ```
