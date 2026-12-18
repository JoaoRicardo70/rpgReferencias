import React, { useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { ehExpansao, normalizarExpansao, TIPOS_EXPANSAO, AREA_BASE_MAX } from '../../core/expansaoDominio';
import { normalizarDireto } from '../../core/usoDireto';
import { normalizarValorDano } from '../../core/habilidadesPoder';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';

const doItem = (p) => {
    const c = normalizarExpansao(p.expansao);
    const efeitos = normalizarDireto(c.efeitosInimigos || {});
    return { tipo: c.tipo, areaBase: String(c.areaBase), continuaAposDerrota: c.continuaAposDerrota, invertida: c.invertida, levarAliados: !!c.levarAliados, levarNeutros: !!c.levarNeutros, ...efeitosParaFormulario(efeitos) };
};

// 🌀 Configuração da Expansão de Domínio, no cartão do Grimório. Custo, buffs do usuário e penalidades contínuas ficam no formulário (Reescrever).
export default function ExpansaoDominioEditor({ poder }) {
    const { updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const cenario = useStore(s => s.cenario);
    const [aberto, setAberto] = useState(false);
    const [f, setF] = useState(null);
    const [erro, setErro] = useState('');
    if (!ehExpansao(poder)) return null;
    const c = normalizarExpansao(poder.expansao);
    const tipo = TIPOS_EXPANSAO.find(t => t.id === c.tipo);
    const ativa = poder.ativa && poder.expansaoAtiva;
    const nomeCena = ativa ? (cenario?.lista?.[ativa.cenaId]?.nome || ativa.cenaId) : '';

    const mudar = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));
    const abrir = () => { setF(doItem(poder)); setErro(''); setAberto(true); };
    const salvar = () => {
        if (String(f.dano.valor).trim() && !normalizarValorDano(f.dano.valor)) { setErro('Dano inválido: use um número (300) ou dados (4d10+20).'); return; }
        const { tipo: t, areaBase, continuaAposDerrota, invertida, levarAliados, levarNeutros, ...efeitos } = f;
        const expansao = normalizarExpansao({ tipo: t, areaBase, continuaAposDerrota, invertida, levarAliados, levarNeutros, efeitosInimigos: normalizarDireto(efeitos) });
        updateFicha((fi) => {
            const p = (fi.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (p) p.expansao = expansao;
        });
        callSave();
        setAberto(false);
    };

    return (
        <div className="expansao-editor">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => (aberto ? setAberto(false) : abrir())}>
                {aberto ? '▼' : '▶'} 🌀 Expansão de Domínio
            </button>
            {!aberto && (
                <div className="uso-direto-selos">
                    <span className="hab-selo">{tipo ? tipo.rotulo : 'Fechada'}</span>
                    <span className="hab-selo">Área base {c.areaBase}{c.tipo === 'aberta' ? ' (x2)' : ''}</span>
                    {c.continuaAposDerrota && <span className="hab-selo">Continua com a derrota</span>}
                    {c.invertida && <span className="hab-selo">Barreira invertida</span>}
                    {ativa && <span className="hab-selo expansao-selo-aberta">Aberta: {ativa.raio} casas em {nomeCena}</span>}
                    {poder.ativa && !poder.expansaoAtiva && <span className="hab-selo">Ligada: coloque o personagem no Mapa da cena ativa</span>}
                </div>
            )}
            {aberto && f && (
                <div className="hab-form">
                    <label>Tipo
                        <select className="input-neon" value={f.tipo} onChange={e => mudar('tipo', e.target.value)}>
                            {TIPOS_EXPANSAO.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                        </select>
                    </label>
                    <label>Área base (casas)
                        <input className="input-neon hab-form-curto" type="number" min="1" max={AREA_BASE_MAX} value={f.areaBase} onChange={e => mudar('areaBase', e.target.value)} />
                    </label>
                    {f.tipo === 'especial' && (
                        <>
                            <p className="grimorio-form-dica hab-form-largo">Especial (Alma): ao abrir, você e os inimigos dentro da área vão para um plano à parte, na mesma cena. Lá dentro só se alcança quem está no mesmo plano; quem ficou de fora continua o combate normalmente.</p>
                            <label className="hab-form-largo"><input type="checkbox" checked={f.levarAliados} onChange={e => mudar('levarAliados', e.target.checked)} /> Levar também os aliados que estiverem dentro da área</label>
                            <label className="hab-form-largo"><input type="checkbox" checked={f.levarNeutros} onChange={e => mudar('levarNeutros', e.target.checked)} /> Levar também os neutros que estiverem dentro da área</label>
                        </>
                    )}
                    {f.tipo === 'fechada' && <label className="hab-form-largo"><input type="checkbox" checked={f.invertida} onChange={e => mudar('invertida', e.target.checked)} /> Barreira invertida: o lado de fora é o reforçado (só você e o Mestre sabem)</label>}
                    <label className="hab-form-largo"><input type="checkbox" checked={f.continuaAposDerrota} onChange={e => mudar('continuaAposDerrota', e.target.checked)} /> Continua aberta mesmo com a derrota do usuário</label>
                    <p className="grimorio-form-dica hab-form-largo">{(TIPOS_EXPANSAO.find(t => t.id === f.tipo) || {}).dica} A área cresce 25% a cada vez que o Poder do usuário é 10x o Poder médio dos jogadores.</p>
                    <p className="grimorio-form-dica hab-form-largo">Efeitos nos inimigos: aplicados a cada inimigo que estiver dentro ao abrir ou que entrar depois (uma vez por inimigo).</p>
                    <EfeitosHabilidadeCampos f={f} mudar={mudar} />
                    <p className="grimorio-form-dica hab-form-largo">Custo, buffs do usuário e penalidades contínuas (Evasiva, Resistência e Acerto marcados para os inimigos) ficam no formulário (Reescrever) e só valem dentro da área.</p>
                    {erro && <p className="hab-aviso hab-form-largo" role="alert">{erro}</p>}
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar Expansão</button>
                        <button type="button" className="btn-neon" onClick={() => setAberto(false)}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}
