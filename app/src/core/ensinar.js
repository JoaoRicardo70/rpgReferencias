// ==========================================
// 🎓 ENSINAR — lógica pura. Um personagem oferece uma Habilidade/Forma/Poder ou Técnica a outro; a oferta fica em
// ficha.ensinamentos[id] do aluno e só vira cópia na ficha dele quando ele aceita. O professor escolhe o NÍVEL DE APRENDIZADO
// (0-100): em Habilidades/Formas/Poderes ele vira a Maestria inicial do aluno (o quanto já domina), então "aprender sem a
// capacidade máxima" é aprender com Maestria menor e treinar depois. Nada aqui fala com Firebase nem com a tela.
// ==========================================
import { temChaveInvalida, LIMITE_IMAGEM_NO_BACKUP } from './backupFicha';
import { aplicarExcecaoRaca, ehHabilidadeDeRaca, normalizarRacasAcesso, normalizarNomeRaca, percentualMinimoDoPoder } from './racas';
import { verificarAcessoHabilidadeRaca } from './racasAcesso';
import { referenciasParaCopia } from './requisitosHabilidade.js';
import { fusaoParaCopia } from './fusao.js';
import { poderEhCopiavel, usaMaestriaRequerida, ehCategoriaForma, idCategoriaPoder, mensagemCategoriaNaoLiberada, MENSAGEM_SINGULARIDADE_NAO_COPIA } from './categoriasPoder';

export const TIPO_PODER = 'poder';     // item de ficha.poderes (Habilidade, Forma ou Poder)
export const TIPO_TECNICA = 'tecnica'; // item de ficha.ataquesElementais

const limitarNivel = (v) => Math.min(100, Math.max(0, Math.round(parseFloat(v) || 0)));

// Cópia limpa do que será ensinado: sem id, sem estado de uso (ativa/equipado) e sem imagem embutida gigante.
export function prepararItemEnsinado(item) {
    const copia = JSON.parse(JSON.stringify(item || {}));
    delete copia.id;
    copia.ativa = false;
    copia.equipado = false;
    // 🌳 Origem e Requisitos apontam para ids da ficha de origem: na cópia ficam só os nomes (core/requisitosHabilidade.js).
    referenciasParaCopia(copia);
    fusaoParaCopia(copia); // 🔀 a Fusão vai Imperfeita: a Perfeita o Mestre libera para cada um
    // A exceção de Raça é do dono que a recebeu: quem aprende precisa ter acesso (ou receber a sua própria exceção do Mestre).
    delete copia.racaExcecao;
    // Marcas do Mestre (bloqueio de Habilidade de Raça, manipulação de DNA) nunca viajam numa cópia.
    delete copia.bloqueio;
    delete copia.manipulaDNA;
    // 🌌 O desbloqueio pela Singularidade é do portador: a cópia não leva a marca (nem gasta Despertar de quem recebe).
    delete copia.despertarSingularidade;
    // Estado de INSTÂNCIA do dono (Forma/Config ligada, recarga, estágio, usos gastos) não viaja: o aluno começa do zero.
    ['concedidoEm', 'formaAtivaId', 'configAtivaId', 'recargaRestante', 'estagioAtual', 'usosRestantes', 'armado', 'mestreDesligou', 'auraNoChao', 'auraAlvo', 'expansaoAtiva'].forEach(k => { delete copia[k]; });
    // Gatilhos: o consentimento (armado) e o desligar do Mestre são da ficha de origem (também nos gatilhos das Formas).
    const limparGatilhos = (lista) => (Array.isArray(lista) ? lista.map((g) => { if (!g || typeof g !== 'object') return g; const { armado, mestreDesligou, ...resto } = g; return resto; }) : lista);
    if (Array.isArray(copia.gatilhos)) copia.gatilhos = limparGatilhos(copia.gatilhos);
    if (Array.isArray(copia.formas)) copia.formas.forEach((f) => {
        if (!f || typeof f !== 'object') return;
        if (Array.isArray(f.gatilhos)) f.gatilhos = limparGatilhos(f.gatilhos);
        // Também os gatilhos das Configurações da Forma.
        if (Array.isArray(f.configs)) f.configs.forEach((c) => { if (c && typeof c === 'object' && Array.isArray(c.gatilhos)) c.gatilhos = limparGatilhos(c.gatilhos); });
    });
    if (typeof copia.imagemUrl === 'string' && copia.imagemUrl.length > LIMITE_IMAGEM_NO_BACKUP && copia.imagemUrl.startsWith('data:')) copia.imagemUrl = '';
    return copia;
}

// Monta a oferta que será gravada na ficha do aluno. Devolve { ok, oferta } ou { ok: false, erro }.
export function montarOferta({ professor, tipo, item, nivel, agora = Date.now(), sorteio = Math.random }) {
    if (!professor) return { ok: false, erro: 'Sem personagem professor.' };
    if (tipo !== TIPO_PODER && tipo !== TIPO_TECNICA) return { ok: false, erro: 'Tipo de ensinamento inválido.' };
    if (!item || typeof item !== 'object' || !String(item.nome || '').trim()) return { ok: false, erro: 'Escolha algo com nome para ensinar.' };
    // Singularidade é impossível de copiar/ensinar (core/categoriasPoder.js).
    if (tipo === TIPO_PODER && !poderEhCopiavel(item)) return { ok: false, erro: MENSAGEM_SINGULARIDADE_NAO_COPIA };
    const copia = prepararItemEnsinado(item);
    if (temChaveInvalida(copia)) return { ok: false, erro: 'Isso tem campos com nomes que o servidor não aceita (. # $ [ ] /).' };
    const id = `ens_${agora}_${Math.floor(sorteio() * 1e6)}`;
    return { ok: true, id, oferta: { id, de: String(professor), tipo, nivel: limitarNivel(nivel), em: agora, item: copia } };
}

// Ofertas pendentes da ficha, da mais antiga para a mais nova.
export function ofertasRecebidas(ficha, tipo) {
    const mapa = ficha && ficha.ensinamentos;
    if (!mapa || typeof mapa !== 'object') return [];
    return Object.keys(mapa)
        .map(k => mapa[k])
        .filter(o => o && typeof o === 'object' && o.id && o.item && (!tipo || o.tipo === tipo))
        .sort((a, b) => (a.em || 0) - (b.em || 0));
}

// Texto de origem gravado na cópia ("Aprendido com X").
export function notaDeOrigem(oferta) {
    return `Aprendido com ${oferta.de}${oferta.tipo === TIPO_TECNICA ? ` (nível ${limitarNivel(oferta.nivel)}%)` : ''}`;
}

// Motivo de a oferta não poder ser aceita agora ('' = pode): categoria que exige liberação do Mestre e o aluno não tem.
// Singularidade é tratada à parte (nunca copia). A oferta NÃO é descartada: dá para aceitar depois da liberação.
export function motivoRecusaOferta(f, oferta) {
    if (!oferta || oferta.tipo !== TIPO_PODER || !oferta.item) return '';
    return mensagemCategoriaNaoLiberada(oferta.item, f);
}

// racasAcesso CONFIÁVEL de uma Habilidade de Raça ofertada: qualquer jogador escreve ofertas no Firebase, então a lista da oferta NÃO vale.
// Vale a do poder correspondente (mesmo id; senão mesmo nome) na ficha REAL do remetente (`fichaRemetente`); sem ficha ou sem o poder = [].
export function racasAcessoConfiavelDaOferta(item, fichaRemetente) {
    const lista = fichaRemetente && Array.isArray(fichaRemetente.poderes) ? fichaRemetente.poderes : [];
    const raciais = lista.filter(p => p && ehHabilidadeDeRaca(p));
    const nome = normalizarNomeRaca(item && item.nome);
    const achado = (item && item.id != null && raciais.find(p => p.id === item.id)) || (nome && raciais.find(p => normalizarNomeRaca(p.nome) === nome)) || null;
    return achado ? normalizarRacasAcesso(achado.racasAcesso) : [];
}

// percentualMinimo CONFIÁVEL (mesma regra da lista de Raças: vale o da ficha real do remetente; sem ela = 0).
export function percentualMinimoConfiavelDaOferta(item, fichaRemetente) {
    const lista = fichaRemetente && Array.isArray(fichaRemetente.poderes) ? fichaRemetente.poderes : [];
    const raciais = lista.filter(p => p && ehHabilidadeDeRaca(p));
    const nome = normalizarNomeRaca(item && item.nome);
    const achado = (item && item.id != null && raciais.find(p => p.id === item.id)) || (nome && raciais.find(p => normalizarNomeRaca(p.nome) === nome)) || null;
    return achado ? percentualMinimoDoPoder(achado) : 0;
}

function aplicarDadosRaciaisConfiaveis(poder, itemOferta, fichaRemetente) {
    delete poder.bloqueio;
    delete poder.manipulaDNA;
    if (!ehHabilidadeDeRaca(poder)) { delete poder.percentualMinimo; return poder; }
    poder.racasAcesso = racasAcessoConfiavelDaOferta(itemOferta, fichaRemetente);
    const min = percentualMinimoConfiavelDaOferta(itemOferta, fichaRemetente);
    if (min > 0) poder.percentualMinimo = min; else delete poder.percentualMinimo;
    return poder;
}

// Acesso de Raça de uma oferta (Habilidade de Raça): { permitido, precisaConfirmarExcecao, mensagem } (core/racas.js).
// `contexto` = { cenario, isMestre, fichaRemetente } (ficha real de quem ofertou, do store). A exceção que vier na oferta é ignorada: vale só a decisão de quem aceita.
export function verificarAcessoOferta(f, oferta, contexto = {}) {
    if (!oferta || oferta.tipo !== TIPO_PODER || !oferta.item) return { permitido: true, precisaConfirmarExcecao: false, mensagem: '' };
    const poder = { ...oferta.item };
    delete poder.racaExcecao;
    aplicarDadosRaciaisConfiaveis(poder, oferta.item, contexto.fichaRemetente);
    return verificarAcessoHabilidadeRaca({ cenario: contexto.cenario, ficha: f, poder, isMestre: contexto.isMestre === true });
}

// Cria, dentro de updateFicha (rascunho `f`), a cópia aprendida e tira a oferta. Devolve o item criado ou null.
// `opcoes` = { cenario, isMestre, excecaoConfirmada, fichaRemetente }: Habilidade de Raça sem acesso só é aceita pelo Mestre com excecaoConfirmada (grava racaExcecao: true).
export function aceitarOferta(f, oferta, novoId, opcoes = {}) {
    if (!f || !oferta || !oferta.item) return null;
    // Já aceita/recusada (duplo clique ou snapshot remoto): não duplica o item.
    if (!f.ensinamentos || !f.ensinamentos[oferta.id]) return null;
    // Oferta de Singularidade (vinda de fora): nunca vira cópia; a oferta é descartada.
    if (oferta.tipo === TIPO_PODER && !poderEhCopiavel(oferta.item)) { removerOferta(f, oferta.id); return null; }
    // Categoria ainda não liberada para o aluno: não cria nada e mantém a oferta pendente.
    if (motivoRecusaOferta(f, oferta)) return null;
    const item = JSON.parse(JSON.stringify(oferta.item));
    delete item.racaExcecao;
    aplicarDadosRaciaisConfiaveis(item, oferta.item, opcoes.fichaRemetente);
    const acesso = verificarAcessoOferta(f, oferta, opcoes);
    if (!acesso.permitido && !(acesso.precisaConfirmarExcecao && opcoes.excecaoConfirmada === true)) return null;
    if (oferta.tipo === TIPO_PODER) aplicarExcecaoRaca(item, !acesso.permitido);
    item.id = novoId;
    item.ensinadoPor = oferta.de;
    const origem = notaDeOrigem(oferta);
    item.notasIA = item.notasIA ? `${origem}. ${item.notasIA}` : origem;
    if (oferta.tipo === TIPO_PODER) {
        const nivel = limitarNivel(oferta.nivel);
        // Habilidade, Poder e as categorias especiais (Ocular/Infinity) ganham a Maestria inicial; Forma também.
        const cat = idCategoriaPoder(item.categoria);
        if (cat && (ehCategoriaForma(cat) || usaMaestriaRequerida(cat))) item.maestria = nivel;
        if (item.categoria === 'forma') item.fadigaPorUso = item.fadigaPorUso ?? 0;
        if (!f.poderes) f.poderes = [];
        f.poderes.push(item);
    } else {
        // 🌀 A Maestria do Genjutsu da Técnica (core/ilusoes.js) é de quem a usa: quem aprende começa no nível do ensino.
        if (item.genjutsu) item.genjutsu = { ...item.genjutsu, maestria: limitarNivel(oferta.nivel) };
        item.equipado = false;
        if (!f.ataquesElementais) f.ataquesElementais = [];
        f.ataquesElementais.push(item);
    }
    removerOferta(f, oferta.id);
    return item;
}

export function removerOferta(f, idOferta) {
    if (f && f.ensinamentos && typeof f.ensinamentos === 'object') {
        // Mantém {} quando esvazia: apagar o nó inteiro (null no Firebase) levaria junto uma oferta nova que chegou agora.
        delete f.ensinamentos[idOferta];
    }
}

// Quem pode receber: todos da mesa menos eu (as chaves de `personagens` já vêm sanitizadas).
export function alunosPossiveis(personagens, meuNomeSanitizado) {
    return Object.keys(personagens || {}).filter(k => k && k !== meuNomeSanitizado).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
