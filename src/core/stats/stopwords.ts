const IT = `il lo la i gli le un uno una un di a da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle
io tu lui lei noi voi loro mi ti ci vi si me te se ne mio mia miei mie tuo tua tuoi tue suo sua suoi sue nostro nostra nostri nostre vostro vostra vostri vostre
questo questa questi queste quello quella quelli quelle codesto stesso stessa
sono sei siamo siete era eri eravamo eravate erano ero fui fosse sia siano sarà sarò saremo sarebbe essere stato stata stati state stare sto stai sta stiamo stanno
ho hai ha abbiamo avete hanno avevo aveva avevamo avevano avere avuto avrà avrei avrebbe abbia
che chi cui come dove quando quanto quanta quanti quante quale quali perché perche cosa
e ed o od ma però anche ancora se quindi dunque oppure pure né neanche nemmeno mentre
non più piu già gia solo tutto tutta tutti tutte ogni altro altra altri altre molto molta molti molte poco poca poi
molto così cosi qui qua lì là sempre mai ora adesso allora prima dopo sopra sotto dentro fuori senza verso fino
fare fatto faccio fai fa facciamo fanno vado vai va andiamo andare vedo vede volta bene sì no ecco boh dai
tipo cioè cioe comunque praticamente insomma magari niente nulla cmq
vabbè vabbe vabbuò ok okay oki sisi nono mah beh bho
lol kek asd xd xdd lmao`;

const EN = `the a an and or but if then than so as of at by for with about against between into through during before after above below to from up down in out on off over under again further once
i me my myself we our ours ourselves you your yours yourself yourselves he him his himself she her hers herself it its itself they them their theirs themselves
what which who whom this that these those am is are was were be been being have has had having do does did doing will would shall should can could may might must
here there when where why how all any both each few more most other some such nor not only own same too very just also now get got its let lets
dont cant wont didnt doesnt isnt arent wasnt werent havent hasnt hadnt im ive ill youre youve thats theres
couldnt shouldnt wouldnt hes shes theyre whats hows lemme gimme
yes yeah yep yup nope nah gonna wanna gotta like really hey well thanks thank thx please pls omg idk tbh btw`;

export const STOPWORDS: ReadonlySet<string> = new Set(`${IT} ${EN}`.split(/\s+/).filter(Boolean));
