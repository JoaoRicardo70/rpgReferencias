import React, { useState, useMemo, useCallback } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { useFichaAtiva } from '../Ficha Def/FichaAlvoContext';
import { alunosPossiveis, verificarAcessoOferta } from '../../core/ensinar';
import { enviarEnsinamento } from '../../services/ensinar';
import { fichaTemRacaOculta } from '../../core/racasVisibilidade';
import { poderEhCopiavel, mensagemCategoriaNaoLiberada, MENSAGEM_SINGULARIDADE_NAO_COPIA } from '../../core/categoriasPoder';
import { derivadasDe } from '../../core/requisitosHabilidade';

const chaveDerivada = (d) => `${d.tipo}:${d.item.id}`;

// 🎓 Botão "Ensinar" de uma Habilidade/Forma/Poder/Técnica: escolhe os alunos e o nível de aprendizado, e envia a oferta.
export default function EnsinarBotao({ tipo, item }) {
    const { nome: meuNome, souEuMesmo, ficha } = useFichaAtiva();
    const personagens = useStore(s => s.personagens);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const cenario = useStore(s => s.cenario);
    const [aberto, setAberto] = useState(false);
    const [escolhidos, setEscolhidos] = useState([]);
    const [nivel, setNivel] = useState(50);
    const [enviando, setEnviando] = useState(false);
    // 🌳 As que nascem desta (core/requisitosHabilidade.js): vão junto por padrão; aqui ficam só as DESMARCADAS.
    const derivadas = useMemo(() => (item ? derivadasDe(ficha, tipo, item.id) : []).filter(d => d.tipo !== 'poder' || poderEhCopiavel(d.item)), [ficha, tipo, item]);
    const [derivadasFora, setDerivadasFora] = useState({});
    const alunos = useMemo(() => alunosPossiveis(personagens, sanitizarNome(meuNome || '')), [personagens, meuNome]);

    // Aviso (não bloqueia): alunos escolhidos que ainda não têm a categoria deste poder liberada pelo Mestre.
    const semLiberacao = useMemo(() => {
        if (tipo !== 'poder') return [];
        return escolhidos.filter(n => mensagemCategoriaNaoLiberada(item, personagens?.[n]));
    }, [tipo, item, escolhidos, personagens]);

    // Aviso (não bloqueia o envio): alunos cuja Raça não tem acesso a esta Habilidade de Raça (o aluno será bloqueado ao aceitar, salvo exceção do Mestre).
    const semAcessoRaca = useMemo(() => {
        if (tipo !== 'poder') return [];
        return escolhidos.filter(n => !verificarAcessoOferta(personagens?.[n], { tipo: 'poder', item }, { cenario, isMestre: false }).permitido);
    }, [tipo, item, escolhidos, personagens, cenario]);

    const alternar = useCallback((nome) => {
        setEscolhidos(l => (l.includes(nome) ? l.filter(n => n !== nome) : [...l, nome]));
    }, []);

    const enviar = useCallback(async () => {
        setEnviando(true);
        try {
            const r = await enviarEnsinamento({ professor: meuNome, tipo, item, nivel, alunos: escolhidos });
            // As derivadas marcadas viram ofertas próprias (o aluno aceita cada uma); a ligação com esta vai pelo nome.
            const levar = r.ok ? derivadas.filter(d => !derivadasFora[chaveDerivada(d)]) : [];
            let foram = 0;
            const naoForam = [];
            for (const d of levar) {
                const rd = await enviarEnsinamento({ professor: meuNome, tipo: d.tipo, item: d.item, nivel, alunos: escolhidos, semFeed: true });
                if (rd.ok) foram++; else naoForam.push(d.item.nome || 'Sem nome');
            }
            if (r.ok) {
                adicionarAviso(`Oferta de "${item.nome}"${foram > 0 ? ` e de ${foram} derivada(s)` : ''} enviada. O aluno decide se aceita.`, 'info');
                if (naoForam.length > 0) adicionarAviso(`Não consegui oferecer: ${naoForam.join(', ')}.`, 'alerta');
                setAberto(false);
                setEscolhidos([]);
            } else {
                adicionarAviso(r.erro, 'alerta');
            }
        } finally {
            setEnviando(false);
        }
    }, [meuNome, tipo, item, nivel, escolhidos, adicionarAviso, derivadas, derivadasFora]);

    if (!souEuMesmo) return null;
    // Singularidade é impossível de ensinar/copiar: o botão fica travado, com o motivo.
    if (tipo === 'poder' && !poderEhCopiavel(item)) {
        return (
            <div className="ensinar">
                <button type="button" className="btn-neon btn-small" disabled title={MENSAGEM_SINGULARIDADE_NAO_COPIA} aria-label={`Ensinar indisponível: ${MENSAGEM_SINGULARIDADE_NAO_COPIA}`}>🚫 Ensinar</button>
                <p className="ensinar-dica">{MENSAGEM_SINGULARIDADE_NAO_COPIA}</p>
            </div>
        );
    }
    return (
        <div className="ensinar">
            <button type="button" className="btn-neon btn-small" onClick={() => setAberto(a => !a)} title="Oferecer este conhecimento a outro personagem">🎓 Ensinar</button>
            {aberto && (
                <div className="ensinar-caixa fade-in">
                    {alunos.length === 0 && <p className="ensinar-dica">Não há outros personagens na mesa.</p>}
                    <div className="ensinar-alunos">
                        {alunos.map(nome => (
                            <label key={nome} className="ensinar-aluno">
                                <input type="checkbox" checked={escolhidos.includes(nome)} onChange={() => alternar(nome)} /> {nome}
                            </label>
                        ))}
                    </div>
                    <label className="ensinar-nivel">
                        Nível de aprendizado: <strong>{nivel}%</strong>
                        <input type="range" min="0" max="100" step="5" value={nivel} onChange={e => setNivel(Number(e.target.value))} aria-label="Nível de aprendizado" />
                    </label>
                    {derivadas.length > 0 && (
                        <div className="ensinar-derivadas" role="group" aria-label="Derivadas que vão junto">
                            <span className="ensinar-dica">🌳 Levar também as que nascem desta:</span>
                            {derivadas.map(d => (
                                <label key={chaveDerivada(d)} className="ensinar-aluno">
                                    <input type="checkbox" checked={!derivadasFora[chaveDerivada(d)]} onChange={() => setDerivadasFora(f => ({ ...f, [chaveDerivada(d)]: !f[chaveDerivada(d)] }))} /> {d.item.nome || 'Sem nome'}
                                </label>
                            ))}
                        </div>
                    )}
                    <p className="ensinar-dica">{tipo === 'poder' ? 'Vira a Maestria inicial do aluno: quanto menor, mais ele ainda precisa treinar.' : 'O aluno recebe uma cópia, anotada com este nível.'} Ele só recebe se aceitar.</p>
                    {semLiberacao.length > 0 && <p className="ensinar-dica">Atenção: {semLiberacao.join(', ')} ainda não {semLiberacao.length > 1 ? 'têm' : 'tem'} esta categoria liberada pelo Mestre (Ficha &gt; pág. 4, Marcados). A oferta fica pendente até a liberação.</p>}
                    {semAcessoRaca.length > 0 && <p className="ensinar-dica">Atenção: {semAcessoRaca.some(n => fichaTemRacaOculta(personagens?.[n])) ? `${semAcessoRaca.join(', ')} pode não ter` : `a Raça de ${semAcessoRaca.join(', ')} não tem`} acesso a esta Habilidade de Raça. {semAcessoRaca.length > 1 ? 'Eles só aprendem' : 'Só aprende'} se o Mestre conceder como exceção.</p>}
                    <button type="button" className="btn-neon btn-gold btn-small" onClick={enviar} disabled={enviando || escolhidos.length === 0}>Enviar oferta</button>
                </div>
            )}
        </div>
    );
}
