import React from 'react';
import { MestreFormProvider, useMestreForm } from './MestreFormContext';
import {
    MestreAcessoNegado,
    MestreVisorJogadores,
    MestreVozSistema,
    MestreForjaNPC
} from './MestreSubComponents';
import MestreControleTurno from './MestreControleTurno';
import EquipesRelacoes from './EquipesRelacoes';
import SugerirHpPainel from './SugerirHpPainel';
import VidaCombatePainel from './VidaCombatePainel';
import CenarioDanoPainel from './CenarioDanoPainel';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import IlusoesPainel from './IlusoesPainel';
import RacasCatalogo from './RacasCatalogo';
import BibliotecaRacialMestre from './BibliotecaRacialMestre';
import MestreSegurarAcao from './MestreSegurarAcao';
import PrestigioLotePainel from './PrestigioLotePainel';
import PainelSelosRelicario from './PainelSelosRelicario';
import PainelHierarquia from './PainelHierarquia';
import SubAbasMestre, { SecaoMestreAncora } from './SubAbasMestre';
import { MestreNotificacoesPedidos } from './MestrePedidosSexta';

function MestreConteudoSeguro() {
    const ctx = useMestreForm();
    if (!ctx) return null;
    if (!ctx.isMestre) return <MestreAcessoNegado />;

    const paineis = {
        combate: (
            <>
                {/* Controle de Turnos do combate (mesma ação do "Passar Turno" do Mapa) */}
                <SecaoMestreAncora id="turnos"><MestreControleTurno /></SecaoMestreAncora>
                {/* 🛡️ Equipes nomeadas, relações entre elas e quem está em qual lado */}
                <EquipesRelacoes />
                {/* ❤️‍🔥 Régua que iguala a resistência dos personagens sem mexer na Vida nem no Poder */}
                <VidaCombatePainel />
                {/* 🌦️ Cenário que fortalece ou enfraquece Tipos de Dano na cena ativa */}
                <CenarioDanoPainel />
                {/* 🌊 Vantagens entre elementos: porcentagens, ligar/desligar e marcar um elemento em alguém */}
                <VantagensElementaisPainel />
                {/* 🌀 Ilusões (Genjutsu): aplicar, acompanhar quem percebeu e quebrar */}
                <IlusoesPainel />
                <SugerirHpPainel />
                {/* ⏳ Quantas Ações cada um pode segurar (Hold Action) */}
                <SecaoMestreAncora id="segurar"><MestreSegurarAcao /></SecaoMestreAncora>
            </>
        ),
        // 🧬 Catálogo de Raças da mesa, quem é de qual raça e Pedidos de Raça
        racas: (
            <>
                <RacasCatalogo />
                {/* 📚 Biblioteca de Habilidades de Raça (publicar uma vez, conceder a cada personagem da Raça) */}
                <BibliotecaRacialMestre />
            </>
        ),
        entidades: (
            <div className="mestre-entidades-linha">
                <SecaoMestreAncora id="jogadores" className="mestre-secao-ancora--visor"><MestreVisorJogadores /></SecaoMestreAncora>
                <div className="mestre-entidades-lateral">
                    <MestreVozSistema />
                    {/* 🎖️ Dar Pontos de Prestígio a vários personagens de uma vez */}
                    <SecaoMestreAncora id="prestigio"><PrestigioLotePainel /></SecaoMestreAncora>
                    {/* ⚜️ Quem tem Arma Espiritual, Forma Verdadeira e Fantasma Nobre */}
                    <SecaoMestreAncora id="relicarios"><PainelSelosRelicario /></SecaoMestreAncora>
                    {/* 📖 Quem tem Poder, Infinity, Singularidade (e o Acesso de A Singularidade) */}
                    <SecaoMestreAncora id="hierarquia"><PainelHierarquia /></SecaoMestreAncora>
                </div>
            </div>
        ),
        // 💀 Forja de Entidades (Boss & NPCs)
        forja: <SecaoMestreAncora id="forja"><MestreForjaNPC /></SecaoMestreAncora>,
    };

    return (
        <div className="mestre-painel-pagina">
            <h2 className="mestre-painel-titulo">👑 DOMÍNIO DO MESTRE</h2>

            {/* 🔔 Pedidos de criação feitos pelos jogadores à Sexta-Feira (visíveis em qualquer sub-aba) */}
            <SecaoMestreAncora id="pedidos"><MestreNotificacoesPedidos /></SecaoMestreAncora>

            {/* 🧭 Sub-abas: Combate, Raças, Entidades e Forja */}
            <SubAbasMestre paineis={paineis} />
        </div>
    );
}

export default function MestrePanel({ className, children }) {
    const hasChildren = React.Children.count(children) > 0
    return (
        <MestreFormProvider>
            <div className={className}>
                {hasChildren ? children : <MestreConteudoSeguro />}
            </div>
        </MestreFormProvider>
    );
}
