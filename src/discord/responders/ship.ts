import { createResponder } from "#base";
import { ResponderType } from "@constatic/base";
import { handleShipButton } from "../../modules/games/ship.js";

// /ship → shipv/<id>/<up|down|stats|marry|friend>: votos do servidor e pedidos de amizade/casamento.

createResponder({
    customId: "shipv/:id/:action",
    types: [ResponderType.Button],
    async run(interaction, { id, action }) {
        if (!interaction.inCachedGuild()) return;
        await handleShipButton(interaction, id, action);
    },
});
