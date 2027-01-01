import React, { useCallback, useEffect, useState } from 'react';
import { salvarConfig } from '../../core/configuracoes';
import { tipoDeAparelho, abertoComoApp } from '../../core/notificacoes';
import { notificacoesSuportadas, permissaoNotificacao, pedirPermissaoNotificacao, notificar } from '../../services/notificacoes';
import { podeInstalar, pedirInstalacao, assinarInstalacao, acabouDeInstalar } from '../../services/instalarApp';

const aparelhoAtual = () => (typeof navigator === 'undefined' ? 'outro' : tipoDeAparelho(navigator.userAgent, { maxTouchPoints: navigator.maxTouchPoints, plataforma: navigator.platform }));
const estaComoApp = () => {
    if (typeof window === 'undefined') return false;
    let modo = false;
    try { modo = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (e) { modo = false; }
    return abertoComoApp({ standalone: !!(window.navigator && window.navigator.standalone), displayModeStandalone: modo });
};

// 📲 Celular e notificações: instalar o app na tela inicial (Android e iPhone) e ligar os avisos da Sexta-Feira.
export default function SecaoCelular({ config }) {
    const aparelho = aparelhoAtual();
    const [comoApp] = useState(estaComoApp);
    const [instalavel, setInstalavel] = useState(podeInstalar);
    const [instalou, setInstalou] = useState(acabouDeInstalar);
    const [permissao, setPermissao] = useState(permissaoNotificacao);
    const [aviso, setAviso] = useState('');

    useEffect(() => assinarInstalacao(() => { setInstalavel(podeInstalar()); setInstalou(acabouDeInstalar()); }), []);

    const instalar = useCallback(async () => {
        const r = await pedirInstalacao();
        if (r === 'accepted') setAviso('✅ Instalado! Abra pelo ícone "RPG System" na tela inicial.');
        else if (r === 'dismissed') setAviso('Instalação cancelada. Dá para instalar depois por aqui ou pelo menu do navegador.');
    }, []);

    const ativar = useCallback(async () => {
        const r = await pedirPermissaoNotificacao();
        setPermissao(r);
        if (r === 'granted') {
            const mostrou = await notificar({ titulo: '💠 Sexta-Feira', corpo: 'Notificações ligadas. Eu aviso quando responder ou quando chegar um recado.', tag: 'teste', forcar: true });
            setAviso(mostrou ? '✅ Notificações ligadas.' : '✅ Permissão dada.');
        } else if (r === 'denied') {
            setAviso('🔕 O navegador bloqueou. Para liberar: toque no cadeado ao lado do endereço (ou nas configurações do app) → Notificações → Permitir.');
        }
    }, []);

    const testar = useCallback(async () => {
        const ok = await notificar({ titulo: '💠 Sexta-Feira', corpo: 'Teste: é assim que eu chamo você.', tag: 'teste', forcar: true });
        setAviso(ok ? 'Mandei uma notificação de teste.' : 'Não consegui mostrar a notificação neste aparelho.');
    }, []);

    const iphoneSemInstalar = aparelho === 'ios' && !comoApp;
    const suportada = notificacoesSuportadas();

    return (
        <div className="def-box config-secao config-celular">
            <h3 className="config-titulo">📲 Celular e notificações</h3>

            {comoApp || instalou ? (
                <p className="config-nota">✅ Você está usando o app instalado.</p>
            ) : (
                <>
                    <p className="config-nota">Instale o app na tela inicial: abre em tela cheia, com ícone próprio, e atualiza sozinho.</p>
                    {instalavel && <div className="config-celular-linha"><button type="button" className="btn-neon btn-green config-botao" onClick={instalar}>📲 Instalar app</button></div>}
                    {aparelho === 'ios' ? (
                        <ol className="config-celular-passos">
                            <li>Abra este site no <strong>Safari</strong>.</li>
                            <li>Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
                            <li>Escolha <strong>Adicionar à Tela de Início</strong> e confirme.</li>
                            <li>Abra pelo ícone <strong>RPG System</strong> (é por ele que as notificações funcionam no iPhone).</li>
                        </ol>
                    ) : !instalavel && (
                        <ol className="config-celular-passos">
                            <li>No <strong>Chrome</strong>, toque no menu <strong>⋮</strong> (canto de cima).</li>
                            <li>Escolha <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).</li>
                        </ol>
                    )}
                </>
            )}

            <h4 className="config-titulo">🔔 Notificações da Sexta-Feira</h4>
            {!suportada || iphoneSemInstalar ? (
                <p className="config-aviso">{iphoneSemInstalar ? 'No iPhone, instale o app (passos acima) e abra pelo ícone para poder ligar as notificações (iOS 16.4 ou mais novo).' : 'Este navegador não mostra notificações.'}</p>
            ) : (
                <>
                    {permissao !== 'granted' ? (
                        <div className="config-celular-linha">
                            <button type="button" className="btn-neon btn-green config-botao" onClick={ativar}>🔔 Ativar notificações</button>
                            {permissao === 'denied' && <span className="config-dica">Bloqueadas no navegador: libere nas permissões do site.</span>}
                        </div>
                    ) : (
                        <div className="config-celular-linha">
                            <span className="config-dica">✅ Permitidas neste aparelho.</span>
                            <button type="button" className="btn-neon config-botao" onClick={testar}>Testar</button>
                        </div>
                    )}
                    <label className="config-linha config-linha-check">
                        <input type="checkbox" checked={config.notificarSexta} onChange={e => salvarConfig({ notificarSexta: e.target.checked })} />
                        <span className="config-rotulo">Quando a Sexta-Feira (ou a BB) responder ou for a sua vez</span>
                    </label>
                    <label className="config-linha config-linha-check">
                        <input type="checkbox" checked={config.notificarRecados} onChange={e => salvarConfig({ notificarRecados: e.target.checked })} />
                        <span className="config-rotulo">Quando chegar um recado pela Sexta-Feira</span>
                    </label>
                    <p className="config-dica">Avisa com o app aberto ou em segundo plano. Com o app fechado de vez (celular bloqueado há muito tempo), o aviso ainda não chega; o recado fica esperando no botão da Sexta.</p>
                </>
            )}
            {aviso && <p className="config-aviso" role="status">{aviso}</p>}
        </div>
    );
}
