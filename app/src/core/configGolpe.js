// ==========================================
// 🧩 Montagem das Habilidades e Técnicas de um golpe no formato de core/engine.js > calcularDano.
// Usada pelo Dano (components/combate/AtaqueFormContext.jsx) e pela simulação do "Sugerir HP" (core/sugerirHp.js).
// ==========================================
import { escalarEfeitosPorEstagio } from './estagios';
import { dadosLimitadosDaTecnica } from './limiteDados';
import { dadosPorAlvosAtingidos, dadosExtraDaFonte } from './danoDados';

export const temFatores = (p) => !!p && !!p.statusFatores && typeof p.statusFatores === 'object' && Object.keys(p.statusFatores).length > 0;

const dadosExtraDaFicha = (p) => (Array.isArray(p.dadosExtra) ? p.dadosExtra : []);

// `atingidos` (opcional): quantos alvos o Acerto em Área acertou, para o `dadoPorAlvo` (core/danoDados.js).
const comDadoPorAlvo = (lista, fonte, atingidos) => {
    const d = dadosPorAlvosAtingidos(fonte, atingidos);
    return d ? [d, ...lista] : lista;
};

// Fonte sem dano próprio (sem dados nem fatores): o dado por alvo entra sozinho, sem trazer junto o Status padrão dela.
const soDadoPorAlvo = (fonte, qtd, extrasProprios, atingidos) => (Number(qtd) || 0) <= 0 && dadosExtraDaFonte({ dadosExtra: extrasProprios }).length === 0
    && !temFatores(fonte) && !!dadosPorAlvosAtingidos(fonte, atingidos);

export function montarHabilidadesDoGolpe({ ficha: minhaFicha, poderes: poderesDoGolpe = [], magias: magiasDoGolpe = [], skillCfg = {}, dadosExtraDoPoder = dadosExtraDaFicha, atingidos = 0 }) {
    const elementosInatos = [];
    (minhaFicha.poderes || []).forEach(p => {
        if (p.ativa && (p.vertente || '').toLowerCase().includes('elemental') && p.elemento) {
            elementosInatos.push(p.elemento.toLowerCase().trim());
        }
    });
    const h = minhaFicha.hierarquia || {};
    if (h.poder && (h.poderVertente || '').toLowerCase().includes('elemental') && h.poderElemento) {
        elementosInatos.push(h.poderElemento.toLowerCase().trim());
    }
    if (h.infinity && (h.infinityVertente || '').toLowerCase().includes('elemental') && h.infinityElemento) {
        elementosInatos.push(h.infinityElemento.toLowerCase().trim());
    }

    const extrasDe = (p) => comDadoPorAlvo(dadosExtraDoPoder(p), p, atingidos);
    const configHabilidades = poderesDoGolpe.map(p => ({
        id: p.id, nome: p.nome, dadosQtd: p.dadosQtd || 0, dadosFaces: p.dadosFaces || 20, custoPercentual: p.custoPercentual || 0,
        custoPercentualMax: p.custoPercentualMax, semComoPoder: !!p.semComoPoder,
        comoPoder: !!skillCfg[p.id]?.comoPoder, percComoPoder: skillCfg[p.id]?.percComoPoder,
        armaVinculada: p.armaVinculada || '', statusUsados: soDadoPorAlvo(p, p.dadosQtd, dadosExtraDoPoder(p), atingidos) ? [] : skillCfg[p.id]?.statusUsados || p.statusUsados || (temFatores(p) ? [] : ['forca']),
        // 🎲 Fórmula de dano (core/danoDados.js): outros tipos de dado e N x atributo, só no dano.
        ...(extrasDe(p).length > 0 ? { dadosExtra: extrasDe(p) } : {}),
        ...(p.statusFatores && typeof p.statusFatores === 'object' && Object.keys(p.statusFatores).length > 0 ? { statusFatores: p.statusFatores } : {}),
        energiaCombustao: skillCfg[p.id]?.energiaCombustao || p.energiaCombustao || 'mana', efeitos: escalarEfeitosPorEstagio(p.efeitos, p),
        vertente: p.vertente || '', elemento: p.elemento || '' 
    }));

    const configMagias = magiasDoGolpe.map(m => {
        const efs = [];
        if (m.bonusTipo && m.bonusTipo !== 'nenhum') efs.push({ atributo: 'todos_status', propriedade: m.bonusTipo, valor: m.bonusValor });
        const isInato = elementosInatos.includes((m.elemento || 'Neutro').toLowerCase().trim());
        // 🎲 Limite de dados do nível do elemento (core/limiteDados.js): passou do limite, os dados excedentes não rolam.
        const dadosM = dadosLimitadosDaTecnica(m, m.dadosExtraQtd, m.dadosExtraFaces || 20);
        
        const extrasM = comDadoPorAlvo([], m, atingidos);
        return {
            ...(extrasM.length > 0 ? { dadosExtra: extrasM } : {}),
            id: m.id, nome: m.nome, dadosQtd: dadosM.qtd, dadosFaces: dadosM.faces || 20, custoPercentual: m.custoValor || 0,
            custoPercentualMax: m.custoValorMax, semComoPoder: !!m.semComoPoder,
            comoPoder: !!skillCfg[m.id]?.comoPoder, percComoPoder: skillCfg[m.id]?.percComoPoder,
            armaVinculada: '', statusUsados: soDadoPorAlvo(m, dadosM.qtd, [], atingidos) ? [] : skillCfg[m.id]?.statusUsados || m.statusUsados || ['inteligencia'],
            energiaCombustao: skillCfg[m.id]?.energiaCombustao || m.energiaCombustao || 'mana', efeitos: efs,
            vertente: isInato ? 'elemental' : 'magia', elemento: m.elemento || 'Neutro'
        };
    });

    return configHabilidades.concat(configMagias);
}
