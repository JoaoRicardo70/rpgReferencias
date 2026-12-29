// ==========================================
// 📋 FICHA TÉCNICA DOS CARTÕES — lógica pura.
//
// O que a Sexta-Feira cria vem cheio de campos (dados, custo, alcance, área, ação, estados, regras). Antes o cartão
// do Grimório e do Arsenal juntava tudo numa linha só ("Mecânica: x | y | z"). Agora cada coisa é um bloco curto de
// leitura rápida (Dano 6d8 · Custo 15% · Alcance 3Q…) e cada efeito vira uma etiqueta. Aqui só os dados; o desenho
// fica em components/shared/FichaTecnica.jsx.
// ==========================================
import { resumirFormulaDeDano, normalizarDadoPorCusto, lerDadoDeDano, formatarDadoDeDano } from './danoDados.js';
import { normalizarSeBloqueado } from './bloqueioParcial.js';
import { textoSemDefesa } from './semDefesa.js';
import { TIPOS_ACAO_TECNICA } from './acoesTecnica.js';
import { ESTADOS } from './condicoes.js';
import { rotuloDoTeste } from './listaDeTestes.js';

const temNumero = (v) => Number.isFinite(Number(v)) && Number(v) > 0;
const ROTULO_ACAO = Object.fromEntries(TIPOS_ACAO_TECNICA.filter(t => t.id).map(t => [t.id, t.rotulo]));
const DICA_SEM_DEFESA = 'O golpe acerta quem tentar se defender assim';
const estadoPorId = (id) => ESTADOS.find(e => e.id === id); // a lista ganha as condições da mesa com o app aberto

// { rotulo, valor, dica? } — só os que têm valor (cartão sem bloco vazio).
function bloco(rotulo, valor, dica) {
    return valor === null || valor === undefined || valor === '' ? null : { rotulo, valor: String(valor), ...(dica ? { dica } : {}) };
}

// Estados que o golpe aplica, como etiquetas ("🩸 Sangrando x2 · 2t · CD 15 CON · só crítico").
// Formato salvo (core/sextaFeiraCriacao.js): { id, stacks, teste: { atributo, cd }, apenasCritico, duracao ("2" ou "1d12+1") }.
export function etiquetasDeEstados(aplicaEstados) {
    return (Array.isArray(aplicaEstados) ? aplicaEstados : []).filter(e => e && (e.id || e.estado)).map((e) => {
        const id = e.id || e.estado;
        const info = estadoPorId(id);
        const partes = [`${info ? `${info.icone} ${info.nome}` : id}${Number(e.stacks) > 1 ? ` x${Number(e.stacks)}` : ''}`];
        const duracao = String(e.duracao ?? '').trim();
        if (duracao) partes.push(/^\d+$/.test(duracao) ? `${duracao}t` : duracao);
        if (e.teste && e.teste.contra) partes.push(`${rotuloDoTeste(e.teste.contra)} contra ${rotuloDoTeste(e.teste.atributo)}`);
        else if (e.teste && temNumero(e.teste.cd)) partes.push(`CD ${Number(e.teste.cd)}${e.teste.atributo ? ` ${String(e.teste.atributo).slice(0, 3).toUpperCase()}` : ''}`);
        if (e.apenasCritico) partes.push('só crítico');
        return partes.join(' · ');
    });
}

export function blocosDoPoder(p) {
    if (!p || typeof p !== 'object') return [];
    const dano = resumirFormulaDeDano(p);
    return [
        bloco('Dano', dano || null),
        bloco('Custo', temNumero(p.custoPercentual) ? `${Number(p.custoPercentual)}%` : null, 'Energia gasta ao usar'),
        bloco('Alcance', `${temNumero(p.alcance) ? Number(p.alcance) : 1}Q`),
        bloco('Área', temNumero(p.area) ? `${Number(p.area)}Q` : null),
        bloco('Defesa', p.uso !== 'direto' ? textoSemDefesa(p) || null : null, DICA_SEM_DEFESA),
        bloco('Ação', ROTULO_ACAO[p.tipoAcao] || null),
    ].filter(Boolean);
}

// `custoTexto`: o custo já calculado pelo cartão da Técnica (redução por Domínio, Ressonância Inata…).
export function blocosDaTecnica(m, { custoTexto = '' } = {}) {
    if (!m || typeof m !== 'object') return [];
    return [
        bloco('Dados', temNumero(m.dadosExtraQtd) ? `+${Number(m.dadosExtraQtd)}d${Number(m.dadosExtraFaces) || 20}` : null),
        bloco('Por energia', normalizarDadoPorCusto(m.dadoPorCusto) ? `+${formatarDadoDeDano(normalizarDadoPorCusto(m.dadoPorCusto))} a cada ${normalizarDadoPorCusto(m.dadoPorCusto).cada}%` : null, 'Energia paga acima do Custo mínimo'),
        bloco('Por alvo extra', lerDadoDeDano(m.dadoPorAlvo) ? `+${formatarDadoDeDano(lerDadoDeDano(m.dadoPorAlvo))}` : null, 'Em Área: soma por alvo atingido além do primeiro'),
        bloco('Se bloqueado', normalizarSeBloqueado(m.seBloqueado) ? `passa ${normalizarSeBloqueado(m.seBloqueado).dano}%` : null, 'Parte do dano que ainda atinge quem bloqueou'),
        bloco('Custo', custoTexto || (temNumero(m.custoValor) ? `${Number(m.custoValor)}%` : 'Livre')),
        bloco('Alcance', `${temNumero(m.alcanceQuad) ? Number(m.alcanceQuad) : 1}Q`),
        bloco('Área', temNumero(m.areaQuad) ? `${Number(m.areaQuad)}Q` : null),
        bloco('Zona', temNumero(m.duracaoZona) ? `${Number(m.duracaoZona)} turnos` : null),
        bloco('Defesa', m.tipoMecanica !== 'suporte' ? textoSemDefesa(m) || null : null, DICA_SEM_DEFESA),
        bloco('Ação', ROTULO_ACAO[m.tipoAcao] || null),
    ].filter(Boolean);
}

export function blocosDoItem(i) {
    if (!i || typeof i !== 'object') return [];
    const arma = i.tipo === 'arma';
    const bonus = i.bonusTipo && i.bonusTipo !== 'nenhum' && String(i.bonusValor ?? '').trim() !== '' && String(i.bonusValor) !== '0'
        ? `${String(i.bonusTipo).startsWith('mult_') ? 'x' : '+'}${i.bonusValor}` : null;
    return [
        bloco('Dano', arma && temNumero(i.dadosQtd) ? `${Number(i.dadosQtd)}d${Number(i.dadosFaces) || 20}` : null),
        bloco('Alcance', arma ? `${temNumero(i.alcance) ? Number(i.alcance) : 1}Q` : null),
        bloco('Defesa', arma ? textoSemDefesa(i) || null : null, DICA_SEM_DEFESA),
        bloco('Bônus', bonus, i.bonusTipo ? String(i.bonusTipo).replace(/_/g, ' ') : undefined),
        bloco('Raridade', i.raridade ? String(i.raridade).charAt(0).toUpperCase() + String(i.raridade).slice(1) : null),
    ].filter(Boolean);
}
