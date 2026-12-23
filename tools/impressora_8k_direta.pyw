"""Ponte local de impressão RAW para a Elgin i7 de 80 mm.

Mantém o serviço apenas em 127.0.0.1 e aceita cupons da aplicação local da 8K.
Recebe os dados do certificado em JSON, desenha o cupom em 576 px e envia a
imagem rasterizada diretamente à fila "Elgin i7 - Texto".
"""

import ctypes as c
import json
import os
import textwrap
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageDraw, ImageFont, ImageOps


HOST = "127.0.0.1"
PORT = 8765
PRINTER_NAME = "Elgin i7 - Texto"
WIDTH = 576
MARGIN = 24
MAX_BODY = 64 * 1024
FONT_DIR = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
LOGO_CANDIDATES = (
    Path(__file__).with_name("logo.png"),
    Path(r"C:\oitokeletronica\8k-eletronica\public\logo.png"),
)


def fonte(tamanho, negrito=False):
    nome = "arialbd.ttf" if negrito else "arial.ttf"
    caminho = FONT_DIR / nome
    try:
        return ImageFont.truetype(str(caminho), tamanho)
    except OSError:
        return ImageFont.load_default()


FONTE_MICRO = fonte(13, True)
FONTE_PEQUENA = fonte(15)
FONTE_PEQUENA_NEGRITO = fonte(15, True)
FONTE_NORMAL = fonte(18)
FONTE_NORMAL_NEGRITO = fonte(18, True)
FONTE_TITULO = fonte(23, True)
FONTE_MARCA = fonte(25, True)


def texto(valor, limite=280):
    valor = "" if valor is None else str(valor)
    return " ".join(valor.replace("\x00", "").split())[:limite]


def linhas_para_largura(desenho, conteudo, fonte_atual, largura):
    conteudo = texto(conteudo)
    if not conteudo:
        return [""]
    palavras = conteudo.split(" ")
    linhas, atual = [], ""
    for palavra in palavras:
        tentativa = palavra if not atual else f"{atual} {palavra}"
        if desenho.textbbox((0, 0), tentativa, font=fonte_atual)[2] <= largura:
            atual = tentativa
        else:
            if atual:
                linhas.append(atual)
            if desenho.textbbox((0, 0), palavra, font=fonte_atual)[2] <= largura:
                atual = palavra
            else:
                tamanho = max(1, int(largura / max(1, desenho.textbbox((0, 0), "M", font=fonte_atual)[2])))
                linhas.extend(textwrap.wrap(palavra, width=tamanho, break_long_words=True, break_on_hyphens=False)[:-1])
                restante = textwrap.wrap(palavra, width=tamanho, break_long_words=True, break_on_hyphens=False)
                atual = restante[-1] if restante else ""
    if atual:
        linhas.append(atual)
    return linhas or [""]


def altura_texto(desenho, fonte_atual):
    caixa = desenho.textbbox((0, 0), "Ag", font=fonte_atual)
    return caixa[3] - caixa[1]


def linha(desenho, y, espessura=1, tracejada=False):
    if tracejada:
        for x in range(MARGIN, WIDTH - MARGIN, 12):
            desenho.line((x, y, min(x + 6, WIDTH - MARGIN), y), fill=0, width=espessura)
    else:
        desenho.line((MARGIN, y, WIDTH - MARGIN, y), fill=0, width=espessura)
    return y + 9


def escreve_centralizado(desenho, y, valor, fonte_atual):
    largura = desenho.textbbox((0, 0), valor, font=fonte_atual)[2]
    desenho.text(((WIDTH - largura) // 2, y), valor, fill=0, font=fonte_atual)
    return y + altura_texto(desenho, fonte_atual)


def escreve_linhas(desenho, x, y, valor, fonte_atual, largura, espacamento=3):
    for parte in linhas_para_largura(desenho, valor, fonte_atual, largura):
        desenho.text((x, y), parte, fill=0, font=fonte_atual)
        y += altura_texto(desenho, fonte_atual) + espacamento
    return y


def linha_dado(desenho, y, titulo, valor, destaque=False):
    titulo = texto(titulo, 46).upper()
    valor = texto(valor)
    fonte_valor = FONTE_NORMAL_NEGRITO if destaque else FONTE_NORMAL
    desenho.text((MARGIN, y), f"{titulo}:", fill=0, font=FONTE_MICRO)
    largura_titulo = desenho.textbbox((0, 0), f"{titulo}: ", font=FONTE_MICRO)[2]
    x_valor = MARGIN + largura_titulo + 5
    y = escreve_linhas(desenho, x_valor, y - 2, valor, fonte_valor, WIDTH - MARGIN - x_valor)
    return y + 2


def logo_preto_branco():
    for caminho in LOGO_CANDIDATES:
        if caminho.exists():
            with Image.open(caminho) as original:
                logo = ImageOps.grayscale(original.convert("RGB"))
                logo = ImageOps.autocontrast(logo).point(lambda px: 0 if px < 150 else 255)
                logo.thumbnail((92, 92))
                return logo
    return None


def montar_cupom(dados):
    imagem = Image.new("L", (WIDTH, 5200), 255)
    desenho = ImageDraw.Draw(imagem)
    y = 20

    logo = logo_preto_branco()
    if logo:
        imagem.paste(logo, (MARGIN, y))
        x_marca = MARGIN + logo.width + 15
        y_marca = y + 8
    else:
        x_marca = MARGIN
        y_marca = y
    desenho.text((x_marca, y_marca), "8K ELETRÔNICA", fill=0, font=FONTE_MARCA)
    desenho.text((x_marca, y_marca + 30), "ASSISTÊNCIA TÉCNICA ESPECIALIZADA", fill=0, font=FONTE_MICRO)
    desenho.text((x_marca, y_marca + 49), "CNPJ 68.753.232/0001-54", fill=0, font=FONTE_MICRO)
    y += max(logo.height if logo else 0, 72) + 11
    y = linha(desenho, y, 3)

    titulo = texto(dados.get("titulo") or "CERTIFICADO DE GARANTIA", 72).upper()
    referencia = texto(dados.get("referencia") or "", 90).upper()
    caixa_topo = y
    y += 12
    y = escreve_centralizado(desenho, y, titulo, FONTE_TITULO) + 5
    if referencia:
        y = linha(desenho, y, 1)
        y = escreve_centralizado(desenho, y, referencia, FONTE_MICRO) + 8
    desenho.rectangle((MARGIN, caixa_topo, WIDTH - MARGIN, y), outline=0, width=2)
    y += 13

    y = linha(desenho, y, 1)
    desenho.text((MARGIN, y), "DADOS DO CLIENTE", fill=0, font=FONTE_MICRO)
    y += altura_texto(desenho, FONTE_MICRO) + 6
    y = linha_dado(desenho, y, "Nome", dados.get("cliente") or "Não informado", destaque=True)
    telefone = texto(dados.get("telefone"))
    if telefone:
        y = linha_dado(desenho, y, "Telefone", telefone)
    y += 8

    produto_topo = y
    y += 10
    desenho.text((MARGIN + 9, y), "PRODUTO GARANTIDO", fill=0, font=FONTE_MICRO)
    y += altura_texto(desenho, FONTE_MICRO) + 8
    y = escreve_linhas(desenho, MARGIN + 9, y, dados.get("produto") or "Produto não informado", FONTE_NORMAL_NEGRITO, WIDTH - (MARGIN * 2) - 18, 2)
    for item in dados.get("dadosProduto") or []:
        y = linha_dado(desenho, y, item.get("titulo"), item.get("valor"), bool(item.get("destaque")))
    y += 5
    desenho.rectangle((MARGIN, produto_topo, WIDTH - MARGIN, y), outline=0, width=2)
    y += 13

    y = linha(desenho, y, 1)
    for item in dados.get("dadosVenda") or []:
        y = linha_dado(desenho, y, item.get("titulo"), item.get("valor"), bool(item.get("destaque")))
    y = linha(desenho, y + 2, 1)

    garantia_topo = y + 6
    y += 16
    y = escreve_centralizado(desenho, y, texto(dados.get("garantia") or "GARANTIA 8K", 70).upper(), FONTE_TITULO) + 7
    y = linha(desenho, y, 1)
    y = escreve_centralizado(desenho, y, f"VÁLIDA ATÉ {texto(dados.get('validade') or 'NÃO INFORMADA').upper()}", FONTE_NORMAL_NEGRITO) + 10
    desenho.rectangle((MARGIN, garantia_topo, WIDTH - MARGIN, y), outline=0, width=3)
    y += 12

    observacao = texto(dados.get("observacao"), 420)
    if observacao:
        observacao_topo = y
        y += 8
        desenho.text((MARGIN + 8, y), "OBSERVAÇÃO", fill=0, font=FONTE_MICRO)
        y += altura_texto(desenho, FONTE_MICRO) + 4
        y = escreve_linhas(desenho, MARGIN + 8, y, observacao, FONTE_PEQUENA, WIDTH - (MARGIN * 2) - 16, 2) + 5
        desenho.rectangle((MARGIN, observacao_topo, WIDTH - MARGIN, y), outline=0, width=1)
        y += 11

    y = linha(desenho, y, 1, tracejada=True)
    termos = "TERMOS DA GARANTIA: cobre defeito técnico confirmado em avaliação. Não cobre mau uso, queda, quebra, líquido, oxidação, queima, instalação inadequada, incompatibilidade de modelo, violação ou reparo por terceiros. Apresente este certificado e o produto para análise."
    y = escreve_linhas(desenho, MARGIN, y, termos, FONTE_PEQUENA, WIDTH - (MARGIN * 2), 2)
    y += 10
    y = linha(desenho, y, 3)
    y = escreve_centralizado(desenho, y + 3, "8K ELETRÔNICA · GARANTIA COM CONFIANÇA", FONTE_PEQUENA_NEGRITO) + 4
    y = escreve_centralizado(desenho, y, "Guarde este comprovante. Obrigado pela preferência!", FONTE_MICRO) + 22

    return imagem.crop((0, 0, WIDTH, min(y, imagem.height)))


def enviar_raw(imagem):
    bits = ImageOps.invert(imagem).point(lambda valor: 255 if valor > 100 else 0, "1")
    dados = b"\x1b@"
    for inicio in range(0, bits.height, 128):
        altura = min(128, bits.height - inicio)
        dados += b"\x1dv0\x00\x48\x00" + bytes([altura, 0]) + bits.crop((0, inicio, WIDTH, inicio + altura)).tobytes()
    dados += b"\n\n\n"

    spooler = c.WinDLL("winspool.drv", use_last_error=True)
    handle = c.c_void_p()

    def conferir(resultado):
        if not resultado:
            raise c.WinError(c.get_last_error())
        return resultado

    conferir(spooler.OpenPrinterW(PRINTER_NAME, c.byref(handle), None))
    try:
        info = (c.c_wchar_p * 3)("Garantia 8K - 80 mm", None, "RAW")
        trabalho = conferir(spooler.StartDocPrinterW(handle, 1, info))
        try:
            conferir(spooler.StartPagePrinter(handle))
            enviados = c.c_ulong()
            conferir(spooler.WritePrinter(handle, dados, len(dados), c.byref(enviados), None))
            if enviados.value != len(dados):
                raise IOError("O cupom foi enviado de forma incompleta para a impressora.")
            conferir(spooler.EndPagePrinter(handle))
            conferir(spooler.EndDocPrinter(handle))
        except Exception:
            spooler.AbortPrinter(handle)
            raise
        return trabalho
    finally:
        spooler.ClosePrinter(handle)


def origem_local(origem):
    if not origem:
        return False
    dados = urlparse(origem)
    return dados.scheme in ("http", "https") and dados.hostname in ("localhost", "127.0.0.1")


class ApiImpressao(BaseHTTPRequestHandler):
    server_version = "8K-Elgin/1.0"

    def log_message(self, formato, *args):
        return

    def responder(self, status, corpo, origem=None):
        conteudo = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(conteudo)))
        if origem_local(origem):
            self.send_header("Access-Control-Allow-Origin", origem)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(conteudo)

    def do_OPTIONS(self):
        origem = self.headers.get("Origin")
        if not origem_local(origem):
            self.responder(403, {"erro": "A impressão direta só aceita o sistema aberto em localhost neste computador."}, origem)
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origem)
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Vary", "Origin")
        self.end_headers()

    def do_GET(self):
        if self.path.split("?", 1)[0] != "/health":
            self.responder(404, {"erro": "Rota não encontrada."}, self.headers.get("Origin"))
            return
        self.responder(200, {"ok": True, "printer": PRINTER_NAME}, self.headers.get("Origin"))

    def do_POST(self):
        origem = self.headers.get("Origin")
        if self.path != "/print":
            self.responder(404, {"erro": "Rota não encontrada."}, origem)
            return
        if not origem_local(origem):
            self.responder(403, {"erro": "A impressão direta só aceita o sistema aberto em localhost neste computador."}, origem)
            return
        try:
            tamanho = int(self.headers.get("Content-Length", "0"))
            if tamanho < 1 or tamanho > MAX_BODY:
                raise ValueError("Tamanho de cupom inválido.")
            dados = json.loads(self.rfile.read(tamanho).decode("utf-8"))
            if not isinstance(dados, dict):
                raise ValueError("Dados de impressão inválidos.")
            trabalho = enviar_raw(montar_cupom(dados))
            self.responder(200, {"ok": True, "job": trabalho}, origem)
        except Exception as erro:
            self.responder(500, {"erro": str(erro)}, origem)


if __name__ == "__main__":
    ThreadingHTTPServer((HOST, PORT), ApiImpressao).serve_forever()
