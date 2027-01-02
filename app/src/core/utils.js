// ==========================================
// UTILITÁRIOS PUROS — Zero dependências
// ==========================================

export function contarDigitos(v) {
    if (!v || isNaN(v) || v <= 0) return 0;
    // Abaixo de 1e21 o texto do inteiro é exato (log10 erra perto de potências de 10 acima de ~1e15).
    if (v >= 1 && v < 1e21) return String(Math.floor(v)).length;
    return Math.floor(Math.log10(v)) + 1;
}

export function tratarUnico(t) {
    if (!t) return [1.0];
    let arr = String(t).split(',');
    let nums = [];
    for (let i = 0; i < arr.length; i++) {
        let n = parseFloat(arr[i].trim());
        if (!isNaN(n)) nums.push(n);
    }
    return nums.length ? nums : [1.0];
}

// "Dezena" do atributo pros Testes de Perícia/Resistência: só os DOIS PRIMEIROS dígitos do valor
// (120 -> 12, 128000 -> 12, 24 -> 24, 5 -> 5), pra o bônus do teste não estourar.
export function modificadorDezena(v) {
    const n = Math.floor(Math.abs(Number(v) || 0));
    if (!Number.isFinite(n) || n === 0) return 0;
    let str = String(n);
    if (str.includes('e')) str = str.split('e')[0].replace('.', '');
    return parseInt(str.substring(0, 2), 10) || 0;
}

// 📐 A REDUÇÃO de atributo/bônus de Acerto, CA, Evasiva e Resistência: MULTIPLICADOR_ATRIBUTO × log10(valor). O bônus entra na redução em proporção ao atributo (ver reduzirComBonus).
// A MESMA conta nos dois lados, contínua (sem saltos entre 99.999 e 100.000) e que cresce devagar: cada 10x no atributo
// vale +4 (100 -> +8, 1.000 -> +12, 100.000 -> +20, 1.000.000 -> +24). O nível de poder entre dois personagens pesa pela
// diferença de Poder Calculado (core/disputaPoder.js), não por um atributo gigante. Sem a Ascensão oculta.
export const MULTIPLICADOR_ATRIBUTO = 4;

// Base fixa da CA, SOMADA DEPOIS da redução (como a Proficiência no Acerto). Sem ela a CA seria só a redução do atributo e quem
// ataca, que ainda soma o d20, acertaria quase sempre; com +12 e atributos iguais o acerto fica perto de 55% (Prof 2).
export const BASE_CA = 12;

export function bonusDeAtributo(v) {
    let n = Math.abs(Number(v) || 0);
    if (Number.isNaN(n) || n < 1) return 0;
    if (n === Infinity) n = Number.MAX_VALUE;
    return Math.round(MULTIPLICADOR_ATRIBUTO * Math.log10(n));
}

// Força de cada ponto de BÔNUS (buffs, itens, Formas, Classe) na redução: cada +1 vale FORCA_BONUS_REDUCAO vezes o atributo.
export const FORCA_BONUS_REDUCAO = 3;

// A REDUÇÃO de CA e Acerto: redução( base × (1 + FORCA_BONUS_REDUCAO × bônus) ), antes da Proficiência e da Diferença de Poder
// (que não são reduzidas, por isso pesam mais). `base` = atributo (a CA soma BASE_CA fora da redução); `bonus` = soma dos bônus de outras fontes.
// Escrita como redução(base) ± MULTIPLICADOR × log10(1 + K × |bônus|): igual à fórmula para bônus positivo, e uma penalidade
// (bônus negativo) tira o mesmo tanto que um buff soma, sem inverter o sinal. O bônus pesa em proporção ao atributo, igual
// para fraco e para forte, e ainda conta com atributo 0. O resultado pode ser negativo (penalidade maior que a base).
export function reduzirComBonus(base, bonus) {
    const b = Number(base) || 0;
    const x = Number(bonus) || 0;
    const parteBase = b >= 1 ? MULTIPLICADOR_ATRIBUTO * Math.log10(Math.min(b, Number.MAX_VALUE)) : 0;
    const parteBonus = x === 0 ? 0 : Math.sign(x) * MULTIPLICADOR_ATRIBUTO * Math.log10(1 + FORCA_BONUS_REDUCAO * Math.min(Math.abs(x), Number.MAX_VALUE / 4));
    const total = Math.round(parteBase + parteBonus);
    return Number.isFinite(total) ? total || 0 : 0;
}

export function pegarDoisPrimeirosDigitos(v) {
    let n = Math.floor(Math.abs(v || 0));
    if (n === 0) return 0;
    
    // 🔥 FIM DO GARGALO DA EVASIVA 🔥
    // A partir de 1000, o Acerto e a CA escalam na perfeição (ex: 21.000 = +21 | 421.000 = +421)
    if (n >= 1000) return Math.floor(n / 1000);
    
    let str = String(n);
    if (str.includes('e')) {
        const firstNums = str.split('e')[0].replace('.', '');
        return parseInt(firstNums.substring(0, 2).padEnd(2, '0'));
    }
    
    if (n <= 100) return n;
    return parseInt(str.substring(0, 2));
}

// 🔥 MIGRAÇÃO: converte itens legados de ficha.passivas[] (escritos pela extinta aba
// "Ficha Narrativa" — ver NarrativaFormContext.jsx) para o formato de ficha.poderes[]
// usado pela aba Habilidades/Formas/Poderes do Grimório atual. Sem essa migração, esses
// itens continuam sendo computados no cálculo (attributes.js ainda lê ficha.passivas),
// mas ficam presos sem nenhuma UI de edição, já que a aba que os criava foi removida.
export function migrarPassivasParaPoderes(passivas) {
    if (!Array.isArray(passivas) || passivas.length === 0) return [];
    // 🔥 id inclui um sufixo aleatório (além de Date.now()+índice) para não colidir
    // caso a migração rode mais de uma vez dentro do mesmo milissegundo (ex: duas
    // chamadas de carregarDadosFicha em sequência rápida antes do persist-back salvar
    // a ficha já migrada e limpar ficha.passivas).
    return passivas.map((p, i) => ({
        id: `legado_passiva_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        nome: p?.nome || 'Habilidade sem nome',
        descricao: '',
        vertente: '',
        elemento: '',
        elementosAfetados: '',
        categoria: 'habilidade',
        ativa: false,
        efeitos: [],
        efeitosPassivos: Array.isArray(p?.efeitos) ? p.efeitos : [],
        imagemUrl: '',
        dadosQtd: 0,
        dadosFaces: 20,
        custoPercentual: 0,
        alcance: 1,
        area: 0,
        armaVinculada: ''
    }));
}

// ==========================================
// 🔥 SINCRONIZAÇÃO MULTIPLAYER (diff parcial + merge 3 vias) 🔥
// ==========================================
function ehObjetoPlano(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

// 🔥 Calcula só os campos que mudaram entre `anterior` (último estado confirmado
// no Firebase) e `atual` (ficha local a salvar), como um mapa de caminhos
// "chave/subchave" -> valor pronto para `update()`. Substitui o antigo `set()`
// da ficha inteira: dois jogadores/abas editando campos DIFERENTES da mesma
// ficha não se esmagam mais, porque cada save só escreve os campos que
// realmente mudaram localmente, e não a ficha inteira. Recursa em objetos
// simples (aninhados a qualquer profundidade); arrays (poderes, inventario,
// condicoes etc.) são tratados como valor atômico — sem diff por item.
export function calcularDiffFirebase(anterior, atual, prefixo = '') {
    const updates = {};
    const anteriorObj = ehObjetoPlano(anterior) ? anterior : {};
    const atualObj = ehObjetoPlano(atual) ? atual : {};
    const chaves = new Set([...Object.keys(anteriorObj), ...Object.keys(atualObj)]);
    for (const chave of chaves) {
        const valorAnterior = anteriorObj[chave];
        const valorAtual = atualObj[chave];
        const caminho = prefixo ? `${prefixo}/${chave}` : chave;
        if (ehObjetoPlano(valorAtual) && ehObjetoPlano(valorAnterior)) {
            Object.assign(updates, calcularDiffFirebase(valorAnterior, valorAtual, caminho));
        } else if (JSON.stringify(valorAnterior) !== JSON.stringify(valorAtual)) {
            updates[caminho] = valorAtual === undefined ? null : valorAtual;
        }
    }
    return updates;
}

// 🔥 Mescla uma atualização remota (`remoto`, o que acabou de chegar do
// Firebase) com a ficha local (`local`), usando `base` (o último estado
// confirmado do Firebase antes desta atualização) para decidir quem venceu
// campo a campo: se o valor local ainda é IGUAL ao `base`, o jogador não
// mexeu nele desde a última sincronização, então o valor remoto pode entrar
// livremente — inclusive um `undefined` remoto genuíno (a chave foi REMOVIDA
// no Firebase, ex: o Mestre apagou uma proficiência/domínio pelo Painel), que
// também precisa ser propagado, senão o próximo save local ressuscitaria a
// chave que acabou de ser apagada por outra pessoa. Se o valor local já MUDOU
// em relação ao `base` (edição não salva ainda, incluindo o caso de o
// jogador ter acabado de CRIAR essa chave localmente, então ainda ausente
// tanto no `base` quanto no `remoto`), o local vence, para nunca apagar o
// que o jogador acabou de digitar. Mesma regra de recursão de
// calcularDiffFirebase (objetos simples recursam, arrays são atômicos).
export function mesclarComRemoto(base, local, remoto) {
    if (ehObjetoPlano(remoto) && ehObjetoPlano(local)) {
        const baseObj = ehObjetoPlano(base) ? base : {};
        const resultado = { ...local };
        const chaves = new Set([...Object.keys(remoto), ...Object.keys(local)]);
        for (const chave of chaves) {
            const valorMesclado = mesclarComRemoto(baseObj[chave], local[chave], remoto[chave]);
            if (valorMesclado === undefined) delete resultado[chave];
            else resultado[chave] = valorMesclado;
        }
        return resultado;
    }
    if (JSON.stringify(local) === JSON.stringify(base)) return remoto;
    // O Firebase devolve as chaves em outra ordem e apaga null, [] e {}: isso sozinho não é edição local. Sem esta
    // checagem, um item que outra pessoa acabou de gravar numa lista era descartado e apagado no próximo save.
    const baseCanonica = canonico(base);
    if (canonico(local) === baseCanonica) return canonico(remoto) === baseCanonica ? local : remoto;
    return comConcedidos(base, local, remoto);
}

function limparVazios(v) {
    if (v === null || v === undefined) return undefined;
    if (Array.isArray(v)) return v.length ? v.map(x => limparVazios(x) ?? null) : undefined;
    if (typeof v !== 'object') return v;
    const saida = {};
    Object.keys(v).sort().forEach((k) => { const x = limparVazios(v[k]); if (x !== undefined) saida[k] = x; });
    return Object.keys(saida).length ? saida : undefined;
}
export const canonico = (v) => JSON.stringify(limparVazios(v));

// Estado de uso em jogo de um poder/Técnica/item (usos, Forma ativa, recarga, equipado…): uma edição vinda de outra pessoa
// nunca mexe nele (core/edicaoSexta.js).
export const CHAVES_DE_ESTADO_ITEM = ['formaAtivaId', 'configAtivaId', 'recargaRestante', 'estagioAtual', 'usosRestantes', 'armado', 'mestreDesligou', 'ativa', 'equipado'];

// Lista editada localmente: o local vence, mas um item que o Mestre (ou a Sexta-Feira) acabou de DAR (marca concedidoEm)
// não se perde. E o contrário: um item dado que SUMIU da mesa (o Mestre desfez) sai daqui também — senão o próximo save
// desta ficha o gravava de volta.
// 🎒 Item do inventário que SAIU na mesa (gasto na Forja, dado numa troca) e que o dono não editou: sai daqui também, mesmo com outra
// mudança local pendente na lista. Equipar ou mexer na quantidade dele não conta como edição.
const TIPOS_DE_INVENTARIO = new Set(['arma', 'armadura', 'artefato', 'acessorio', 'consumivel', 'mundano']);
const semEstadoDeUso = (i) => canonico(Object.fromEntries(Object.entries(i).filter(([k]) => k !== 'quantidade' && k !== 'editadoEm' && !CHAVES_DE_ESTADO_ITEM.includes(k))));

function comConcedidos(base, local, remotoBruto) {
    // A lista inteira sumiu da mesa (o Firebase apaga []): vale como lista vazia, para o desfazer do último item também valer.
    const remoto = remotoBruto === null || remotoBruto === undefined ? [] : remotoBruto;
    if (!Array.isArray(local) || !Array.isArray(remoto)) return local;
    const idsDe = (lista) => new Set((Array.isArray(lista) ? lista : []).filter(i => i && i.id != null).map(i => String(i.id)));
    const naBase = idsDe(base);
    const noRemoto = idsDe(remoto);
    const basePorId = new Map((Array.isArray(base) ? base : []).filter(i => i && i.id != null).map(i => [String(i.id), i]));
    const desfeito = (i) => !!(i && i.id != null && naBase.has(String(i.id)) && !noRemoto.has(String(i.id))
        && (i.concedidoEm || (TIPOS_DE_INVENTARIO.has(i.tipo) && semEstadoDeUso(i) === semEstadoDeUso(basePorId.get(String(i.id))))));
    let mantidos = local.some(desfeito) ? local.filter(i => !desfeito(i)) : local;
    // ✏️ Item que alguém editou na mesa (marca editadoEm nova): a versão da mesa vale (core/edicaoSexta.js).
    const edicaoNaBase = new Map((Array.isArray(base) ? base : []).filter(i => i && i.id != null).map(i => [String(i.id), i.editadoEm]));
    const remotoPorId = new Map(remoto.filter(i => i && i.id != null).map(i => [String(i.id), i]));
    const editadoNaMesa = (i) => {
        if (!i || i.id == null) return null;
        const r = remotoPorId.get(String(i.id));
        return r && r.editadoEm && r.editadoEm !== edicaoNaBase.get(String(i.id)) && r.editadoEm !== i.editadoEm ? r : null;
    };
    // O estado em jogo (usos, Forma ativa, equipado…) da cópia local continua: a edição da mesa nunca mexe nele.
    const comEstadoLocal = (r, i) => {
        const estado = {};
        CHAVES_DE_ESTADO_ITEM.forEach((k) => { if (i[k] !== undefined) estado[k] = i[k]; });
        return { ...r, ...estado };
    };
    if (mantidos.some(editadoNaMesa)) mantidos = mantidos.map(i => { const r = editadoNaMesa(i); return r ? comEstadoLocal(r, i) : i; });
    const conhecidos = new Set([...(Array.isArray(base) ? base : []), ...local].filter(Boolean).map(i => String(i.id)));
    const novos = remoto.filter(i => i && i.concedidoEm && i.id != null && !conhecidos.has(String(i.id)));
    return novos.length ? [...mantidos, ...novos] : mantidos;
}

export function isFisico(s) {
    return ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaesp', 'carisma', 'stamina', 'constituicao'].includes(s.toLowerCase());
}

export function isEnergia(s) {
    return ['mana', 'aura', 'chakra', 'corpo'].includes(s.toLowerCase());
}

// ==========================================
// 🌌 FORMATADOR DE POWER LEVEL (ESCALA DIVINA)
// ==========================================
export function formatarPoderCosmico(valor) {
    if (valor === undefined || valor === null || valor === '') return "0";

    let strVal = String(valor).trim().toLowerCase();
    let baseNum = 0;
    let expoente = 0;
    let sinal = '';

    // Número com casas decimais (ex.: Poder dividido pelo Divisor): só a parte inteira conta
    // para a escala — antes o ponto decimal era descartado junto com os não-dígitos e o valor
    // aparecia 10x, 100x... maior ("12345678.5" virava "123,45 Milhões").
    const numero = Number(valor);
    if (Number.isFinite(numero)) {
        if (numero < 0) sinal = '-';
        strVal = String(Math.trunc(Math.abs(numero))).toLowerCase();
    }

    if (strVal.includes('e')) {
        const parts = strVal.split('e');
        baseNum = parseFloat(parts[0]);
        expoente = parseInt(parts[1].replace('+', ''));
    } else {
        const valLimpo = strVal.replace(/[^0-9]/g, '');
        if (valLimpo.length <= 6) return Number(valor).toLocaleString('pt-BR');
        
        expoente = valLimpo.length - 1;
        const digits = valLimpo.substring(0, 5); 
        baseNum = parseFloat(digits) / Math.pow(10, digits.length - 1); 
    }

    if (expoente < 6) return Number(valor).toLocaleString('pt-BR');

    const sufixos = [
        { lim: 36, nome: ' Undecilhões' },
        { lim: 33, nome: ' Decilhões' },
        { lim: 30, nome: ' Nonilhões' },
        { lim: 27, nome: ' Octilhões' },
        { lim: 24, nome: ' Septilhões' },
        { lim: 21, nome: ' Sextilhões' },
        { lim: 18, nome: ' Quintilhões' },
        { lim: 15, nome: ' Quatrilhões' },
        { lim: 12, nome: ' Trilhões' },
        { lim: 9,  nome: ' Bilhões' },
        { lim: 6,  nome: ' Milhões' }
    ];

    for (let i = 0; i < sufixos.length; i++) {
        if (expoente >= sufixos[i].lim) {
            const diff = expoente - sufixos[i].lim;
            const valorFinal = baseNum * Math.pow(10, diff);
            let formatado = valorFinal % 1 === 0 
                ? valorFinal.toLocaleString('pt-BR') 
                : valorFinal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
            return `${sinal}${formatado}${sufixos[i].nome}`;
        }
    }
    return Number(valor).toLocaleString('pt-BR');
}