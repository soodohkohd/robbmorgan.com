#!/bin/zsh
S=${0:A:h}; V=${S:h}/views
typeset -A L
L[morning]="The hour: early morning. The windows face WEST, so there is NO direct sun and NO sun patches on walls, floor or desk: remove them. Soft, neutral, bright hazy skylight, gentle and even; the lamp is off (unlit). The plaster stays warm greige. Any sky is pale, luminous, nearly white near the horizon, the sea pale silvery blue."
L[evening]="The hour: sunset. The low orange sun is over the sea to the north-west: golden-orange light rakes in from the window, soft warm patches on the walls and floor, the rest falling into rich dusky brown shadow; lamps glow softly. Any sky is amber to gold, no clouds, the sea bronze with glitter, shore palms nearly silhouettes."
L[night]="The hour: late night. No daylight and no sun patches: remove them. Any sky is deep navy, the sea almost black-blue and plain. The moon is NOT in this view: no moon, no moonlit path on the water. The room is lit only by its own warm lamps and soft warm picture lights from the ceiling just out of frame; the plaster stays the same WARM greige, never blue or grey, falling into warm brown shadow, deep but readable; the desk top is very dark walnut."
one() { v=$1; t=$2; extra=(); [ $v != e ] && extra=(edge-$v-$t.png); echo "$L[$t]" | $S/gen.sh time2 office-$v-$t-b office-$v-day.png desk-$t.png $extra >/dev/null; cp $S/gen/run-office-$v-$t-b/out.png $V/office-$v-$t.png && echo ok $v $t; }
for t in morning evening night; do for v in ${@:-s n e}; do one $v $t & done; done; wait
