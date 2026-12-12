import React from 'react';
import { ATRIBUTOS_DO_ARREMESSO, TIPOS_REQUISITO, DIFICULDADE_DE_TECNICA, DIFICULDADE_MAXIMA } from '../../core/empurrao';

// 👊 Como o "Empurra" de um Poder ou Habilidade funciona: sentido, atributos do teste, dificuldade e o que o alvo precisa ter
// para sequer tentar resistir. Tudo opcional: vazio = padrão.
export default function ArremessoTecnicaCampos({ valor, aoMudar }) {
    const v = valor || {};
    const req = v.req || {};
    const mudar = (campos) => aoMudar({ ...v, ...campos });
    const atributos = ATRIBUTOS_DO_ARREMESSO.map(([id, nome]) => <option key={id} value={id}>{nome}</option>);
    return (
        <div className="arremesso-tecnica">
            <label>Sentido
                <select className="input-neon" aria-label="Sentido do arremesso" value={v.puxa ? 'puxa' : 'empurra'} onChange={e => mudar({ puxa: e.target.value === 'puxa' })}>
                    <option value="empurra">Empurra para longe</option>
                    <option value="puxa">Puxa para perto</option>
                </select>
            </label>
            <label>Atacante testa
                <select className="input-neon" aria-label="Atributo de quem arremessa" value={v.atq || ''} onChange={e => mudar({ atq: e.target.value })}>
                    <option value="">Força (padrão)</option>
                    {atributos}
                </select>
            </label>
            <label>Alvo resiste com
                <select className="input-neon" aria-label="Atributo de quem resiste" value={v.def || ''} onChange={e => mudar({ def: e.target.value })}>
                    <option value="">Força ou Constituição (padrão)</option>
                    {atributos}
                </select>
            </label>
            <label title="Soma no teste de quem arremessa">Dificuldade +
                <input type="number" min="0" max={DIFICULDADE_MAXIMA} className="input-neon arremesso-tecnica-num" aria-label="Dificuldade extra para resistir" placeholder={String(DIFICULDADE_DE_TECNICA)} value={v.dif ?? ''} onChange={e => mudar({ dif: e.target.value })} />
            </label>
            <label>Para resistir é preciso
                <select className="input-neon" aria-label="Exigência para resistir" value={req.tipo || ''} onChange={e => mudar({ req: e.target.value ? { tipo: e.target.value, nome: '', valor: '' } : null })}>
                    <option value="">Nada em especial</option>
                    {TIPOS_REQUISITO.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                </select>
            </label>
            {req.tipo === 'atributo' && (
                <select className="input-neon" aria-label="Qual atributo é exigido" value={req.nome || ''} onChange={e => mudar({ req: { ...req, nome: e.target.value } })}>
                    <option value="">Escolha…</option>
                    {atributos}
                </select>
            )}
            {(req.tipo === 'dominio' || req.tipo === 'tecnica') && (
                <input className="input-neon" maxLength={60} aria-label={req.tipo === 'dominio' ? 'Nome do Domínio exigido' : 'Nome da Técnica exigida'} placeholder={req.tipo === 'dominio' ? 'Nome do Domínio' : 'Nome (variantes valem)'} value={req.nome || ''} onChange={e => mudar({ req: { ...req, nome: e.target.value } })} />
            )}
            {(req.tipo === 'atributo' || req.tipo === 'dominio') && (
                <input type="number" min="1" className="input-neon arremesso-tecnica-num" aria-label="Valor mínimo exigido" placeholder="mínimo" value={req.valor || ''} onChange={e => mudar({ req: { ...req, valor: e.target.value } })} />
            )}
        </div>
    );
}
