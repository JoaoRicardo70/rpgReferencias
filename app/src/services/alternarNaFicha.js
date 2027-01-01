// ==========================================
// 🔀 LIGAR, DESLIGAR E EQUIPAR — a regra única dos três botões (Poder/Forma, item do Arsenal e Técnica Elemental), sem tela: quem chama passa
// a ficha e como mudá-la (`updateFicha(callback)`), e recebe { gravou, feed: [entradas], aviso }. As telas mostram o aviso e publicam o feed
// (PoderesFormContext, ArsenalFormContext, ElementosFormContext); a Sexta-Feira faz o mesmo quando a pessoa pede (services/comandosSexta.js).
// ==========================================
import { motivoItemAnulado } from '../core/anulacao';
import { rolarTesteAtivar, registrarFalhaAoAtivar } from '../core/testeAtivar';
import { iniciarBloqueioDepois, motivoCustosBloqueados, textoBloqueioIniciado } from '../core/bloqueioDepois';
import { poderBloqueado } from '../core/racas';
import { poderBloqueadoParaDono } from '../core/racasVisibilidade';
import { limiteDeUsos, podeUsar, gastarUso, descreverUsos } from '../core/usosPoder';
import { registrarGastoDeEnergia } from '../core/zenkaiMedicao';
import { lerCustosPorTurno, cobrarCustoDeAtivacao, faltaEnergiaParaLigar, desligarNaEdicao, desligarSemCascata, desligarOutrosDoGrupo, acertarDependentes, desligarOQuePerdeuRequisito } from '../core/custoPorTurno';
import { ligadosDoMesmoGrupo } from '../core/grupoExclusivo';
import { fotoDoEquipado, guardadasDesde, motivoContratoImpede } from '../core/contratoArma';
import { avaliarRequisitos, textoFaltaRequisitos } from '../core/requisitosHabilidade';
import { emRecarga, mensagemRecarga, iniciarRecarga } from '../core/recargaPoder';
import { rolarAoDesligar, aplicarDanoEmSiMesmo } from '../core/aoDesligar';
import { anotarAlvoDaArea } from '../core/auraTurno';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../core/vitals';
import { sincronizarEscudoDoPoder, normalizarEscudoAoLigar } from '../core/escudos';
import { dispararEventoNaFicha } from '../core/gatilhosAplicar';
import { itemQuebrado } from '../core/durabilidade';
import { fatorDaFicha } from './vidaCombate';

const barrado = (aviso) => ({ gravou: false, feed: [], aviso });

// `opcoes.semAoDesligar`: desligar por edição/exclusão não cobra o "ao desligar" (core/aoDesligar.js), só o desligar manual.
export function alternarPoder({ ficha: minhaFicha, id, opcoes, nome: meuNome, cenaId: cenaAtivaId = 'default', cenario = null, isMestre = false, alvoSelecionado, updateFicha }) {
    // 🔁 Usos limitados (core/usosPoder.js): ligar uma técnica sem usos restantes é barrado; ligar gasta 1 uso. Desligar não gasta.
    const atual = (minhaFicha.poderes || []).find(po => po && po.id === id);
    // 🎯 Uso direto em alvos (core/usoDireto.js) não liga: tem o botão Usar.
    if (atual && !atual.ativa && atual.uso === 'direto') return barrado(`"${atual.nome}" é de uso direto: use o botão ⚡ Usar.`);
    // 🚫 Anulada por alguém (core/anulacao.js): não liga até o próximo turno. Desligar sempre pode.
    if (atual && !atual.ativa && motivoItemAnulado(minhaFicha, 'poderes', atual)) return barrado(motivoItemAnulado(minhaFicha, 'poderes', atual));
    if (atual && !atual.ativa && !podeUsar(minhaFicha, atual, cenaAtivaId)) {
        return barrado(`"${atual.nome}" já usou todos os usos (${descreverUsos(minhaFicha, atual, cenaAtivaId)}). Eles voltam ao ${limiteDeUsos(atual).por === 'cena' ? 'trocar de cena ou descansar' : 'descansar'}.`);
    }
    // ⏳ Recarga em turnos (core/recargaPoder.js): ligar de novo só depois de esperar; ligar inicia a contagem.
    if (atual && !atual.ativa && emRecarga(atual)) return barrado(mensagemRecarga(atual));
    // ⛔ Energia bloqueada depois de outra Habilidade (core/bloqueioDepois.js): o que gasta essa energia para ficar ligado não liga.
    const bloqueioEnergia = atual && !atual.ativa ? motivoCustosBloqueados(minhaFicha, lerCustosPorTurno(atual.custoPorTurno).custos) : '';
    if (bloqueioEnergia) return barrado(`"${atual.nome}" não liga. ${bloqueioEnergia}`);
    // 🔒 Habilidade de Raça bloqueada (não despertou / Domínio insuficiente): não liga. Desligar sempre pode.
    if (atual && !atual.ativa) {
        const bloq = poderBloqueado(cenario, minhaFicha, atual);
        if (bloq.bloqueado) return barrado(`"${atual.nome}" está bloqueada. ${poderBloqueadoParaDono(cenario, minhaFicha, atual, isMestre).motivo}`);
        // 🌳 Requisitos (core/requisitosHabilidade.js): Forma/Habilidade ligada, arma, Pacto... Sem eles, não liga.
        const req = avaliarRequisitos(minhaFicha, atual, cenario);
        if (!req.ok) return barrado(textoFaltaRequisitos(atual, req));
    }
    // 🎲 Teste para ligar (core/testeAtivar.js): rola fora do rascunho para o Immer não rolar de novo.
    const semEnergia = atual && !atual.ativa ? faltaEnergiaParaLigar(minhaFicha, atual) : '';
    if (semEnergia) return barrado(semEnergia); // sem energia nem rola: a tentativa não se perde
    const teste = atual && !atual.ativa ? rolarTesteAtivar(minhaFicha, atual) : null;
    let testeValeu = false;
    // 💥 Ao desligar à mão (core/aoDesligar.js): rola os dados fora do rascunho para o dano não se repetir se o Immer reexecutar.
    const danoAoDesligar = atual && atual.ativa && !(opcoes && opcoes.semAoDesligar) ? rolarAoDesligar(atual) : 0;
    // 🔀 Quem sai na troca de grupo (core/grupoExclusivo.js) desliga como se fosse à mão: o dano ao desligar também rola aqui fora.
    const danosDaTroca = atual && !atual.ativa ? Object.fromEntries(ligadosDoMesmoGrupo(minhaFicha, atual).map(x => [String(x.id), rolarAoDesligar(x)])) : {};
    // Dano realmente aplicado no rascunho (o clique pode chegar com `minhaFicha` velho): só ele vai para o Feed.
    let danoAplicado = 0;
    const textosGatilhosDesligar = [];
    let semEspacoEscudo = '';
    let textoAtivacao = '';
    let faltouAtivacao = '';
    let gastosAtivacao = [];
    let textosBloqueio = [];
    let desligadosEmCascata = [];
    let trocados = [];
    let guardadas = [];
    updateFicha((ficha) => {
        if (!ficha.poderes) return;
        const p = ficha.poderes.find(po => po.id === id);
        if (!p) return;
        // 🌳 Confere os requisitos também no RASCUNHO (o clique pode chegar com `minhaFicha` velho).
        if (!p.ativa && !avaliarRequisitos(ficha, p, cenario).ok) return;
        if (!p.ativa && p.uso === 'direto') return; // 🎯 uso direto nunca liga (core/usoDireto.js)

        // 1. Antes de ligar/desligar, capturamos os Máximos ESTÁVEIS de cada barra.
        const oldM = capturarMaximosAtuais(ficha);
        const equipadoAntes = fotoDoEquipado(ficha);

        // 🔁 Confere os usos também no RASCUNHO: o check de fora usa o último render e pode estar desatualizado (clique duplo, snapshot remoto).
        if (!p.ativa && !podeUsar(ficha, p, cenaAtivaId)) return;
        if (!p.ativa && emRecarga(p)) return;
        if (!p.ativa && motivoCustosBloqueados(ficha, lerCustosPorTurno(p.custoPorTurno).custos)) return;
        if (!p.ativa && poderBloqueado(cenario, ficha, p).bloqueado) return;

        // 🎲 Falhou no teste: não liga e não gasta energia nem uso.
        testeValeu = !p.ativa && !!teste;
        if (testeValeu && !teste.passou) { registrarFalhaAoAtivar(ficha, p); return; }

        // 💥 Custo na ativação (opção do Poder `cobrarAoAtivar`, core/custoPorTurno.js): cobra uma vez ao LIGAR; sem energia, não liga.
        if (!p.ativa) {
            const cobranca = cobrarCustoDeAtivacao(ficha, p);
            if (!cobranca.ok) { faltouAtivacao = cobranca.texto; return; }
            textoAtivacao = cobranca.texto;
            gastosAtivacao = cobranca.gastos;
        }

        // 2. Mudamos o status da forma (o que engatilha o novo Máximo de Status)
        p.ativa = !p.ativa;
        if (p.ativa) { gastarUso(ficha, p, cenaAtivaId); iniciarRecarga(p); }
        anotarAlvoDaArea(p, alvoSelecionado); // 📍 área fixa "no alvo"
        // 🛡️ Escudo do Poder (escudoAoLigar): cria ao ligar, remove ao desligar (core/escudos.js).
        if (p.ativa && normalizarEscudoAoLigar(p.escudoAoLigar) && !sincronizarEscudoDoPoder(ficha, p, true)) semEspacoEscudo = p.nome;
        else if (!p.ativa) sincronizarEscudoDoPoder(ficha, p, false);
        // ⛔ O preço de depois (core/bloqueioDepois.js). Desligar por edição/exclusão não cobra.
        if (!p.ativa && !(opcoes && opcoes.semAoDesligar)) iniciarBloqueioDepois(ficha, p);

        // 3. Re-escala "atual" de cada barra pra manter a MESMA % no novo Máximo. (Nada se gasta!)
        rescalarVitaisProporcional(ficha, oldM);
        // 💥 Zenkai: a energia paga ao ativar entra no gasto (só com combate ativo, como o custo por turno).
        if (gastosAtivacao.length > 0 && Number(ficha.iniciativa) > 0) registrarGastoDeEnergia(ficha, { drenos: gastosAtivacao });
        // 🌳 Desligou: o que exigia ESTE ligado desliga junto (em cascata).
        // 🔀 Ligou: os outros do mesmo grupo desligam (core/grupoExclusivo.js).
        if (p.ativa) {
            trocados = desligarOutrosDoGrupo(ficha, p);
            // A troca pode ter aberto vaga para o escudo.
            if (p.ativa && semEspacoEscudo && trocados.length > 0 && sincronizarEscudoDoPoder(ficha, p, true)) semEspacoEscudo = '';
            textosBloqueio = trocados.filter(t => !t.secreta).map(t => textoBloqueioIniciado(ficha.poderes.find(x => x && String(x.id) === t.id), meuNome)).filter(Boolean);
            trocados.forEach((t) => {
                if (danosDaTroca[t.id] > 0) t.dano = aplicarDanoEmSiMesmo(ficha, danosDaTroca[t.id], { nome: meuNome, cenaId: cenaAtivaId, textos: textosGatilhosDesligar, fatorVida: fatorDaFicha(ficha) });
                try { dispararEventoNaFicha(ficha, { tipo: 'poderDesligou', poderId: t.id }, { cenaId: cenaAtivaId, nome: meuNome }).textos.forEach(x => textosGatilhosDesligar.push(x)); } catch (e) { console.error('Gatilhos da troca de grupo falharam', e); }
            });
        }
        if (!p.ativa) {
            const semBloqueio = !!(opcoes && opcoes.semAoDesligar);
            desligadosEmCascata = acertarDependentes(ficha, semBloqueio ? desligarNaEdicao : desligarSemCascata).nomes;
            if (!semBloqueio) textosBloqueio = ficha.poderes.filter(x => x && !x.ativa && (x.id === p.id || desligadosEmCascata.includes(x.nome))).map(x => textoBloqueioIniciado(x, meuNome)).filter(Boolean);
        }
        guardadas = guardadasDesde(equipadoAntes, ficha); // 📜 acabou o que suspendia o contrato da Arma Espiritual
        if (danoAoDesligar > 0 && !p.ativa) danoAplicado = aplicarDanoEmSiMesmo(ficha, danoAoDesligar, { nome: meuNome, cenaId: cenaAtivaId, textos: textosGatilhosDesligar, fatorVida: fatorDaFicha(ficha) });
        // 🔔 Gatilhos poderLigou / poderDesligou (core/gatilhos.js).
        // Desligar por edição/exclusão (semAoDesligar) não é um desligar "de verdade": não dispara gatilhos.
        if (p.ativa || !(opcoes && opcoes.semAoDesligar)) {
            try { dispararEventoNaFicha(ficha, { tipo: p.ativa ? 'poderLigou' : 'poderDesligou', poderId: String(id) }, { cenaId: cenaAtivaId, nome: meuNome }).textos.forEach(t => textosGatilhosDesligar.push(t)); } catch (e) { console.error('Gatilho de Poder falhou', e); }
        }
    });

    if (faltouAtivacao) return barrado(faltouAtivacao);
    const feed = [];
    let aviso = '';
    if (testeValeu) feed.push({ tipo: 'skill', nome: meuNome, nomeTeste: `Ligar ${atual.nome}`, atributoAlvo: 'ativar', total: teste.total, detalheCalc: `${teste.rotulo}: dado ${teste.dado}, precisava de ${teste.cd}. ${teste.passou ? 'Ligou.' : 'Não ligou.'}` });
    if (testeValeu && !teste.passou) aviso = `"${atual.nome}" não ligou: tirou ${teste.total} e precisava de ${teste.cd}.${Number(minhaFicha.iniciativa) > 0 ? ' Dá para tentar de novo no próximo turno.' : ''}`;
    if (textoAtivacao) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔋 ${textoAtivacao}` });
    if (semEspacoEscudo) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `🛡️ Sem espaço para o escudo de ${semEspacoEscudo}` });
    if (textosGatilhosDesligar.length > 0) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosGatilhosDesligar.join(' · ')}` });
    const trocadosNoFeed = trocados.filter(t => !t.secreta);
    if (trocadosNoFeed.length > 0) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔀 ${meuNome} trocou: desligou ${trocadosNoFeed.map(t => t.nome).join(', ')}` });
    trocados.filter(t => t.dano > 0).forEach(t => feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `💥 ${t.secreta ? 'Uma Habilidade' : t.nome} ao desligar causou ${t.dano.toLocaleString('pt-BR')} de dano em ${meuNome}` }));
    if (guardadas.length > 0) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `📜 O contrato voltou a valer: ${meuNome} guardou ${guardadas.join(', ')}` });
    if (desligadosEmCascata.length > 0) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `🌳 Desligou junto (dependia de ${atual ? atual.nome : 'outra Habilidade'}): ${desligadosEmCascata.join(', ')}` });
    if (textosBloqueio.length > 0) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: textosBloqueio.join(' · ') });
    if (danoAplicado > 0 && atual) feed.push({ tipo: 'sistema', nome: 'SISTEMA', texto: `💥 ${atual.nome} ao desligar causou ${danoAplicado.toLocaleString('pt-BR')} de dano em ${meuNome}` });
    return { gravou: true, feed, aviso };
}

// 🗡️ Item do Arsenal. A Ação de equipar (core/acaoPoder.js > equiparCobraReacao) é cobrada por quem chama, antes.
export function motivoNaoEquipar(ficha, item) {
    if (!item || item.equipado) return '';
    if (itemQuebrado(item)) return `${item.nome || 'Este item'} está quebrado. Conserte-o antes de equipar.`;
    return motivoContratoImpede(ficha, item) || '';
}
export function alternarItem({ ficha: fichaAtual, id, nome, cenaId = 'default', updateFicha }) {
    const motivo = motivoNaoEquipar(fichaAtual, (fichaAtual?.inventario || []).find(i => i && i.id === id));
    if (motivo) return barrado(motivo);
    const textosGatilhos = [];
    updateFicha((ficha) => {
        if (!ficha.inventario) return;
        const itemIndex = ficha.inventario.findIndex(i => i && i.id === id);
        if (itemIndex === -1) return;

        const oldM = capturarMaximosAtuais(ficha);

        const itemToEquip = ficha.inventario[itemIndex];
        if (!itemToEquip.equipado && motivoContratoImpede(ficha, itemToEquip)) return;
        if (!itemToEquip.equipado && (itemToEquip.tipo === 'arma' || itemToEquip.tipo === 'armadura')) {
            ficha.inventario.forEach(i => {
                if (i.tipo === itemToEquip.tipo && i.equipado) i.equipado = false;
            });
        }
        ficha.inventario[itemIndex].equipado = !ficha.inventario[itemIndex].equipado;
        // 🌳 Trocar/desequipar arma: o que exigia a arma (ou estar desarmado) desliga.
        desligarOQuePerdeuRequisito(ficha);

        if (!ficha.inventario[itemIndex].equipado) {
            ficha.inventario[itemIndex].formaAtivaId = null;
            ficha.inventario[itemIndex].configAtivaId = null;
        }

        rescalarVitaisProporcional(ficha, oldM);
        // 🔔 Gatilho armaTrocada (core/gatilhos.js): só ao EQUIPAR uma arma (não ao desequipar); alimenta contadores/efeitos por arma.
        const equipado = ficha.inventario[itemIndex];
        if (equipado.equipado && equipado.tipo === 'arma') {
            try { dispararEventoNaFicha(ficha, { tipo: 'armaTrocada', armaTipo: String(equipado.armaTipo || '') }, { cenaId, nome }).textos.forEach(t => textosGatilhos.push(t)); } catch (e) { console.error('Gatilho de arma falhou', e); }
        }
    });
    return { gravou: true, aviso: '', feed: textosGatilhos.length > 0 ? [{ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosGatilhos.join(' · ')}` }] : [] };
}

// ✨ Técnica Elemental: preparar ou guardar.
export function alternarTecnica({ id, cenario = null, updateFicha }) {
    let faltou = '';
    updateFicha((ficha) => {
        if (!ficha.ataquesElementais) return;
        const itemIndex = ficha.ataquesElementais.findIndex(i => i && i.id === id);
        if (itemIndex === -1) return;
        const t = ficha.ataquesElementais[itemIndex];
        // 🌳 Requisitos (core/requisitosHabilidade.js): sem eles, a Técnica não é equipada.
        if (!t.equipado) {
            // 🚫 Técnica anulada por alguém (core/anulacao.js): não é preparada até o próximo turno.
            const anulada = motivoItemAnulado(ficha, 'ataquesElementais', t);
            if (anulada) { faltou = anulada; return; }
            const req = avaliarRequisitos(ficha, t, cenario);
            if (!req.ok) { faltou = textoFaltaRequisitos(t, req); return; }
        }
        t.equipado = !t.equipado;
        if (!t.equipado) desligarOQuePerdeuRequisito(ficha);
    });
    return faltou ? barrado(faltou) : { gravou: true, feed: [], aviso: '' };
}
