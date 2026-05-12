# Scan Livre PDF Pro V3

App/PWA gratuito para digitalizar documentos e gerar PDF direto no navegador.

## Recursos incluídos

- 100% HTML, CSS e JavaScript.
- Sem login, sem senha, sem anúncios e sem backend.
- Sem permissão de internet no app, exceto para carregar a própria página no primeiro acesso.
- Instalável como PWA no celular/desktop.
- Service worker para uso offline após o primeiro carregamento.
- Câmera via navegador.
- Importação de imagens.
- Detecção automática básica de bordas.
- Recorte manual com 4 cantos arrastáveis.
- Lupa ao arrastar os cantos.
- Correção de perspectiva.
- Rotação antes de adicionar a página.
- Rotação de páginas já adicionadas.
- Filtros: Original, Documento colorido, Documento nítido, Reduzir sombras, Cinza, Preto e branco, P&B suave.
- Várias páginas no mesmo PDF.
- Reordenação por botões e arrastar/soltar no desktop.
- Nome personalizado do PDF.
- Página A4 automática em retrato/paisagem ou tamanho original da imagem.
- Compressão selecionável: alta qualidade, equilibrada ou PDF leve.
- Histórico local de projetos no navegador.
- Compartilhamento direto quando o navegador suporta Web Share API.
- Tema claro/escuro.

## Deploy no Vercel

1. Extraia este ZIP.
2. Envie a pasta `scan_livre_pdf_v3` para um repositório GitHub ou faça upload direto no Vercel.
3. Framework: `Other`.
4. Build Command: deixe vazio.
5. Output Directory: deixe vazio ou use `.`.
6. Faça deploy.

## Teste local

```bash
cd scan_livre_pdf_v3
python3 -m http.server 8080
```

Abra:

```text
http://localhost:8080
```

## Observações importantes

- Câmera e instalação PWA exigem HTTPS ou localhost. No Vercel isso funciona porque a URL usa HTTPS.
- Tudo é processado localmente no aparelho do usuário.
- A detecção automática é local e gratuita. Em fotos com pouco contraste, use o recorte manual.
- Se uma versão antiga ficar em cache, limpe os dados do site ou remova e reinstale o PWA.

## Privacidade

As imagens capturadas ficam no dispositivo/navegador do usuário. O app não envia fotos, PDFs nem dados para servidor.
