# Prises d'escalade du thème Film

Comment dessiner de nouvelles prises (`assets/images/film/holds/`) qui gardent la même identité visuelle. Les images ne viennent ni d'une photo ni d'un générateur d'images : ce sont des reliefs calculés en Python, éclairés puis « tirés » en noir et blanc et en cinq couleurs. Code : `scripts/holds/`.

| Fichier | Rôle |
| --- | --- |
| `engine.py` | L'identité visuelle : lumière, peau, contraste, couleurs, liseré. **Commun à toutes les prises, ne pas le modifier pour une prise.** |
| `shapes.py` | Une fonction par prise : contour, relief, vis. C'est ici qu'on travaille. |
| `make.py` | Dessine, exporte en 420 px, compose la planche de contrôle, copie dans l'app. |

## 1. Lancer

```bash
python3 -m venv .venv && .venv/bin/pip install -r scripts/holds/requirements.txt
.venv/bin/python scripts/holds/make.py
```

Compter une à deux minutes pour tout, une dizaine de secondes pour une seule prise en donnant son nom (`make.py plank`). Le résultat est dans `scripts/holds/out/` (ignoré par git), avec `sheet.png` : les premières prises de l'app en haut, les nouvelles dessous, sur les fonds clair et sombre du thème.

La graine (troisième paramètre de `Hold`) fixe la texture : même graine, même image. `ridge`, `crescent`, `stump`, `pyramid` et `plank` se redessinent ainsi à l'identique, à la compression près. `edge`, `pinch`, `pocket` et `sloper` sont les prises d'origine : leur code n'a pas été conservé, seules les images existent. Elles servent de **référence** : la lumière et les couleurs ont été calées dessus. Ne pas les écraser.

## 2. L'identité visuelle

- **De vraies prises.** Volumes, réglettes, pinces, plats, poches, bacs, en résine ou en bois. Jamais d'objet figuratif : une série de prises en forme d'objets a été refusée. Pour varier, décliner une même famille (proportions, courbure, inclinaison) plutôt que chercher l'originalité.
- **Vue de face, une seule lumière**, en haut à gauche. Faces éclairées presque blanches, ombres noires en bas à droite, peu de gris moyens.
- **Peau de résine** : grain vermiculé fin et bosses douces. Bois : verni, cernes irréguliers. Bande d'accroche : noire et granuleuse.
- **Couleurs** : noir et blanc, orange, rose, violet, rouge, turquoise. Les couleurs sont un duotone du noir et blanc, plus doux, qui n'atteint ni le noir ni le blanc.
- **Liseré blanc** régulier autour de la prise, fond transparent, aucune ombre portée.
- **Lisible en petit** : une ligne de bloc l'affiche dans 40 × 34 pt. Une silhouette nette et deux ou trois grands plans valent mieux que des détails.

### Les vis

C'est ce qui a demandé le plus de corrections.

- Chaque trou est **entièrement sur une face pleine** : jamais à cheval sur une arête, ni au bord du contour, ni dans une poche.
- Leur place est logique pour fixer la prise : une par face sur un volume, réparties sur la longueur d'une réglette, aux extrémités et au milieu d'une grande prise.
- Petites : rayon 5 à 7 pour un volume, 7 à 10 ailleurs, 12 au plus pour la vis principale. Trop grosses, elles cassent l'échelle.

## 3. Dessiner une prise

L'unité est un repère où une prise fait environ 400 de long, `y` vers le bas. Laisser 10 unités autour du contour : le script s'arrête si le liseré est coupé.

```python
def crimp():
    """Thin resin edge."""
    s = Hold(420, 150, 61).outline([(14, 60), (120, 18), (398, 60), (372, 118), (70, 134)], corner=8)
    z = s.dome(44, 30)
    for x, y in [(120, 84), (290, 84)]:
        z = s.bolt(z, x, y)
    return s, shade(s, z)
```

Puis l'ajouter à `DRAFTS`, en bas de `shapes.py`, et lancer `make.py crimp`.

| Pour obtenir | Utiliser | Exemple |
| --- | --- | --- |
| Un corps bombé | `dome(hauteur, épaule)` | `stump` |
| Une arête entre deux pentes | `crest(ligne, hauteurs, positions)` | `ridge`, `crescent` |
| Des faces planes | `facets(sommets, pentes)` | `pyramid` |
| Une surface libre | `through(points)` | |
| Une poche, un creux | `ellipse(...)` pour creuser `z`, `s.dark` pour noircir le fond | `pockets` |
| Une bande d'accroche noire | `shade_with_grip(s, z, band)` | `stump` |
| Du bois | le même, avec `wood=growth_rings(...)` | `plank` |
| Une vis à insert métallique | `insert_bolt` et `washer=` | `stump` |
| Une partie lisse et brillante | baisser `s.rough` (1 : granuleux, 0 : poli) | `pockets` |
| Une prise tournée | un troisième résultat, en degrés antihoraires | `crescent` |

Repères : hauteur de 45 à 90, `blur(z, 1.2 * U)` avant les vis pour adoucir un relief trop net. Tourner l'image tourne aussi sa lumière : rester sous 15°, au-delà tourner le contour.

## 4. Contrôler

Ouvrir `sheet.png` et la regarder vraiment, puis une image seule en grand :

1. À côté des prises d'origine, la nouvelle a-t-elle la même lumière, le même contraste, le même grain ?
2. Reconnaît-on une prise qu'on pourrait acheter ?
3. Chaque vis est-elle sur une face pleine ?
4. Le noir et blanc et les couleurs sont-ils lisibles sur les deux fonds ?
5. La forme se distingue-t-elle des autres en petit ?

**Montrer les propositions à l'utilisateur et attendre son choix avant de les ajouter à l'app.** Quand il corrige une prise, ne changer que ce qu'il demande et garder la graine.

## 5. Ajouter à l'app

1. Dans `shapes.py`, passer la prise de `DRAFTS` à `SHIPPED`. Son nom est un seul mot, sans tiret : le tiret sépare la forme de la couleur.
2. `make.py <nom> --install` copie les six images (`<nom>.webp` et `<nom>-<couleur>.webp`). Une image déjà dans l'app n'est remplacée qu'avec `--replace`.
3. `src/features/film/pile.ts` : ajouter le nom à `HoldShape` et sa proportion à `HOLD_RATIOS` (hauteur / largeur) : `make.py` affiche la ligne à coller.
4. `src/features/film/holds.tsx` : ajouter les six `require`.
5. L'utiliser : empilements du parcours d'arrivée (`intro.tsx`), ou cotations (`SHAPES` dans `grade-route.ts`). Ajouter une forme à `SHAPES` décale les prises de toutes les cotations : `tests/film/grade-route.test.ts` vérifie qu'elles restent uniques et que deux notes proches n'ont pas la même forme.
6. Mettre à jour la liste des formes dans `docs/design-system.md`, puis lint, typecheck et tests.
