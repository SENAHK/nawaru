# Blocs du thème Film

Comment dessiner des blocs dans le style de `scripts/boulders/reference/climbing.webp`. Comme les prises (`docs/holds.md`), ce sont des reliefs calculés en Python, éclairés puis tirés avec un grain argentique. Code : `scripts/boulders/`.

Six blocs sont dans l'app, dans `assets/images/film/boulders/` et `src/features/film/boulders.ts`. Celui de la catégorie Climbing est `climbingBoulder` : **`mandala`** (le n° 3 des maquettes, page 21). Pour en changer, modifier cette seule constante, puis revoir la largeur et le ratio de la semaine d'exemple (`WEEK`, `intro.tsx`). Les cinq autres sont prêts mais pas encore affichés.

L'image de référence, `climbing.webp`, est l'ancien bloc de l'app. Elle vient d'avant ce générateur : son code n'a pas été conservé, ne pas l'écraser.

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/boulders/requirements.txt
.venv/bin/python scripts/boulders/make.py              # tous, une à deux minutes
.venv/bin/python scripts/boulders/make.py rhino hampi  # seulement ceux-là
.venv/bin/python scripts/boulders/make.py mandala-granite --install  # le copie aussi dans l'app
```

Les images (`<nom>-bw.webp` et `<nom>-ochre.webp`, 880 px environ) et la planche de contrôle `sheet.png`, qui commence par le bloc de référence, sont dans `scripts/boulders/out/` (ignoré par git).

## Identité visuelle

- **De vrais blocs grimpables** : une face lisible, une arête, un dévers ou un toit, un pied posé au sol. Une silhouette inspirée d'un bloc réel reste un rocher : ni éléphant de dessin animé, ni bonhomme de neige.
- **Quelques grands plans calmes** plutôt qu'une peau très accidentée : trop de relief fin donne de l'écorce. La matière vient surtout des taches, des coulures et du grain.
- Une seule lumière, en haut à gauche : dessus clair, dévers dans l'ombre.
- Liseré blanc **découpé aux ciseaux**, en petits segments droits, et ombre douce très légère. C'est la différence avec les prises, dont le liseré est régulier.
- Noir et blanc, et ocre (la couleur de la catégorie Climbing).

## La sélection

L'utilisateur a retenu six blocs (`columbia`, `mandala`, `dreamtime`, `lappnor`, `livinlarge`, `cacodemon`) et demandé une surface plus lisse, type granit : ce sont les `<nom>-granite`, faits avec `polish=0.8`. Partir de ce rendu pour les prochains blocs. Pas de fissures (`cracks=False`), sauf la rampe de `cacodemon` : l'utilisateur les a fait retirer.

## Dessiner un bloc

Une fonction par bloc dans `shapes.py`, ajoutée à `BOULDERS`. La graine fixe la texture : la garder pour retoucher un bloc.

| Pour obtenir | Utiliser |
| --- | --- |
| La silhouette | `outline(points)`, `smooth=True` pour un grès ou un calcaire rond |
| Des faces et des arêtes | `relief([lignes de points (x, y, hauteur)])` |
| Un volume rond | `dome(hauteur, épaule)` |
| Une roche cassée | `chisel(taille, pente)` |
| Des strates, un gneiss rubané | `beds(z, épaisseur, relief, angle)` |
| Une fissure, une marche, un trou | `crack`, `step`, `hole` |
| Un granit lisse, à cristaux fins | `Boulder(..., polish=0.8)` |
| Le même bloc sans fissures ni strates | `Boulder(..., cracks=False)` |
| Des taches, des coulures | `stain`, `streaks` |
| Le grain de la roche | `shade(..., grit=)` : 0,5 calcaire, 0,6 grès, 1,3 granite |

Un dévers est une face dont la hauteur diminue vers le bas : elle passe seule dans l'ombre.

Montrer les propositions à l'utilisateur et attendre son choix avant d'en ajouter à l'app. Ensuite : `--install`, puis une ligne dans `boulders.ts`.
