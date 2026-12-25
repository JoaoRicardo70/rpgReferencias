import React from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { formasDaArma, formaDaArmaEmUso, trocarFormaDaArma } from '../../core/formasDaArma';
import { desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';

// 🔁 Troca a forma de combate da Arma Espiritual (Relicário, aba Ataque e Livro do Mapa). Some quando a arma não tem formas.
// Grava na ficha ativa (a minha, ou a do personagem que o Mestre está controlando no Mapa).
// `chave` (opcional): de qual relíquia ('armaEspiritual' | 'fantasmaNobre'); sem ela, a que está em uso.
export default function SeletorFormaArma({ ficha, bloqueado = false, chave }) {
    const { updateFicha } = useFichaAtiva();
    const salvar = useCallSaveAtivo();
    const formas = formasDaArma(ficha, chave);
    if (formas.length === 0) return null;
    const emUso = formaDaArmaEmUso(ficha, chave);
    const trocar = (id) => {
        updateFicha((f) => {
            const antes = capturarMaximosAtuais(f);
            if (!trocarFormaDaArma(f, id, chave)) return;
            desligarOQuePerdeuRequisito(f); // o tipo da arma pode ter mudado
            rescalarVitaisProporcional(f, antes);
        });
        salvar();
    };
    return (
        <label className="seletor-forma-arma">🔁 Forma {chave === 'fantasmaNobre' ? 'do Fantasma Nobre' : 'da Arma Espiritual'}
            <select className="input-neon" value={emUso ? emUso.id : ''} disabled={bloqueado} title={bloqueado ? 'O Mestre travou este controle.' : undefined} onChange={e => trocar(e.target.value)}>
                <option value="">Como ela é</option>
                {formas.map(f => <option key={f.id} value={f.id}>{f.nome}{f.dano ? ` (${f.dano})` : ''}</option>)}
            </select>
        </label>
    );
}
