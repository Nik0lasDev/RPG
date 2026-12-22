# Teste de Kamehameha

▶️ **[JOGAR AGORA](https://nik0lasdev.github.io/teste-de-kamehameha/)**

## Multiplayer por conexão direta

- Um jogador seleciona **Multiplayer → Criar sala** e compartilha o código de 6 caracteres.
- Até três amigos podem entrar na sala (quatro jogadores contando o anfitrião).
- Os personagens e suas posições são sincronizados por WebRTC.
- O computador do anfitrião mantém a sessão; se ele fechar o jogo ou perder a conexão, a sala termina.
- Não é necessário alugar uma máquina para hospedar as partidas.

A conexão usa PeerJS para sinalização pública e WebRTC para a comunicação direta entre navegadores. O serviço de sinalização ajuda os jogadores a se encontrarem, mas não hospeda o mundo do jogo. Algumas redes com NAT/firewall restritivo podem impedir a conexão direta; nessas redes pode ser necessário um serviço TURN.

**Estado atual:** esta primeira etapa implementa criação/entrada em salas e sincronização de movimento dos personagens. Combate PvP, equipes 2v2 e sincronização de habilidades ainda precisam ser integrados.
