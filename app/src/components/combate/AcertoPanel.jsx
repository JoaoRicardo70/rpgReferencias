import React from 'react';
import { AcertoFormProvider } from './AcertoFormContext';
import {
    AcertoClasseBuffs,
    AcertoStatsSelector,
    AcertoDadosConfig,
    AcertoVantagensGrid,
    AcertoArsenalScanner,
    AcertoDistanciaHUD,
    AcertoRolarButton
} from './AcertoSubComponents';

export default function AcertoPanel({ className, children }) {
    const hasChildren = React.Children.count(children) > 0
    return (
        <AcertoFormProvider>
            <div className={['acerto-panel', className].filter(Boolean).join(' ')}>
                {hasChildren ? children : (
                    <section className="def-box combate-cartao acerto-cartao">
                        <AcertoClasseBuffs />
                        <AcertoStatsSelector />
                        <div className="acerto-numeros">
                            <AcertoDadosConfig />
                            <AcertoVantagensGrid />
                        </div>
                        <AcertoArsenalScanner />
                        <AcertoDistanciaHUD />
                        <AcertoRolarButton />
                    </section>
                )}
            </div>
        </AcertoFormProvider>
    );
}