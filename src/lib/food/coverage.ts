/**
 * The food coverage test: 300 things people actually type, Indian (every region) and worldwide, with misspellings
 * and casual phrasing. Each pairs what's typed with what a right answer's name looks like (a pattern).
 */
export const CASES: [string, RegExp][] = [
  // North Indian
  ['2 rotis', /roti|chapat|phulka/i], ['chapathi', /chapat|roti/i], ['phulka', /phulka|roti|chapat/i], ['aloo paratha', /potato par|aloo par|aloo/i],
  ['gobi paratha', /gobi|cauliflower/i], ['paneer paratha', /paneer.*par/i], ['naan', /naan/i], ['butter naan', /naan/i], ['garlic naan', /naan/i],
  ['tandoori roti', /roti/i], ['dal makhani', /dal makhani/i], ['dal fry', /dal/i], ['dal tadka', /dal/i], ['rajma chawal', /rajma|kidney/i],
  ['chole', /chole|chana|channa|chickpea/i], ['chole bhature', /chole|bhatur/i], ['panner butter masala', /paneer.*butter|butter.*paneer/i],
  ['palak paneer', /palak paneer|spinach.*paneer/i], ['shahi paneer', /paneer/i], ['kadai paneer', /paneer/i], ['matar paneer', /paneer/i],
  ['paneer tikka', /paneer tikka/i], ['butter chicken', /butter chicken|murgh makhani/i], ['chicken tikka', /chicken tikka/i],
  ['tandoori chicken', /tandoori chicken/i], ['chicken curry', /chicken curry/i], ['mutton curry', /mutton|lamb|goat/i], ['rogan josh', /rog?h?an josh/i],
  ['aloo gobi', /aloo gobi|potato.*cauliflower|cauliflower.*potato/i], ['bhindi masala', /bhindi|okra|ladies/i], ['baingan bharta', /baingan|brinjal|eggplant/i],
  ['kadhi chawal', /kadhi/i], ['kadhi pakora', /kadhi/i], ['pakora', /pakora|pakoda|bhaji/i], ['samosa', /samosa/i], ['kachori', /kachori/i],
  ['aloo tikki', /tikki|potato cutlet|aloo/i], ['jeera rice', /jeera rice|cumin rice/i], ['veg pulao', /pulao|pulav/i], ['khichdi', /khi?t?ch?(d|r)i/i],
  ['lassi', /lassi/i], ['sweet lassi', /lassi/i], ['chaas', /chaas|buttermilk/i], ['raita', /raita/i], ['halwa', /halwa/i],
  ['gajar halwa', /carrot halwa|gajar/i], ['kheer', /kheer|payas/i], ['jalebi', /jalebi/i], ['gulab jamun', /gulab jamun/i], ['rasmalai', /rasmalai|ras malai/i],
  ['ladoo', /lad+(o|u)/i], ['barfi', /barfi|burfi/i], ['chicken biryani', /chicken biryani/i], ['biriyani', /biryani/i], ['veg biryani', /veg.*biryani|biryani/i],
  ['egg curry', /egg curry/i], ['keema', /keema|mince/i], ['egg bhurji', /egg bhurji|scrambled egg/i], ['omelette', /omelet/i], ['boiled egg', /egg.*boiled|boiled egg/i],
  // West Indian
  ['poha', /poha/i], ['upma', /upma/i], ['misal pav', /misal/i], ['vada pav', /vada pav/i], ['pav bhaji', /pav bhaji/i], ['sabudana khichdi', /sabudana|sago/i],
  ['dhokla', /dhokla/i], ['khandvi', /khandvi/i], ['thepla', /thepla/i], ['undhiyu', /undhiyu/i], ['puran poli', /puran/i], ['thalipeeth', /thalipeeth/i],
  ['dabeli', /dabeli/i], ['bhel puri', /bhel/i], ['sev puri', /sev puri|puri/i], ['pani puri', /pani puri|golgappa|puchka/i], ['ragda pattice', /ragda|pattice/i],
  ['shrikhand', /shrikhand/i], ['modak', /modak/i], ['batata vada', /batata vada|potato vada/i], ['kothimbir vadi', /kothimbir|coriander/i],
  // South Indian
  ['idli', /idli/i], ['2 idly with sambar', /idli/i], ['masala dosa', /masala dosa/i], ['plain dosa', /dosa/i], ['rava dosa', /rava dosa|dosa/i],
  ['uttapam', /uttapam|uthappam/i], ['medu vada', /medu vada|vada/i], ['sambar', /sambar/i], ['rasam', /rasam/i], ['coconut chutney', /coconut chutney/i],
  ['curd rice', /curd rice|yogurt rice/i], ['lemon rice', /lemon rice/i], ['bisi bele bath', /bisi bele/i], ['pongal', /pongal/i], ['appam', /appam/i],
  ['puttu', /puttu/i], ['idiyappam', /idiyappam|string hopper/i], ['avial', /avial|aviyal/i], ['kerala fish curry', /fish curry/i], ['chicken 65', /chicken 65/i],
  ['hyderabadi biryani', /biryani/i], ['mysore pak', /mysore pak/i], ['payasam', /payasam|kheer/i], ['filter coffee', /coffee/i], ['ragi mudde', /ragi/i],
  ['pesarattu', /pesarattu|dosa/i], ['gongura', /gongura/i], ['kozhukattai', /kozhukattai|kolukattai|modak/i], ['sundal', /sundal|chickpea|chana/i],
  // East and North-East Indian
  ['litti chokha', /litti/i], ['sattu', /sattu/i], ['macher jhol', /mach|fish curry/i], ['rasgulla', /rasgul+a|rosogol+a/i], ['sandesh', /sandesh/i],
  ['mishti doi', /mishti doi|sweet curd|yogurt/i], ['luchi', /luchi|puri/i], ['aloo posto', /posto|poppy/i], ['momos', /momo/i], ['chicken momos', /momo/i],
  ['thukpa', /thukpa/i], ['chhena poda', /chhena poda|chena/i], ['pakhala', /pakhala|fermented rice/i], ['masor tenga', /tenga|fish/i], ['jhalmuri', /jhalmuri|puffed rice|muri/i],
  ['ghugni', /ghugni|peas/i], ['dal pitha', /pitha/i], ['eromba', /eromba/i], ['smoked pork', /pork/i], ['bamboo shoot', /bamboo/i],
  // breakfast, snacks, basics
  ['bread', /bread/i], ['brown bread', /bread.*(whole|wheat|brown)|brown bread/i], ['toast with butter', /toast|bread/i], ['oats', /oat/i],
  ['cornflakes', /corn ?flakes/i], ['muesli', /muesli/i], ['maggi', /maggi|instant noodle|ramen noodle/i], ['peanut butter', /peanut butter/i], ['jam', /jam|preserve/i],
  ['honey', /honey/i], ['ghee', /ghee/i], ['butter', /^butter|butter,/i], ['paneer', /paneer|cottage cheese/i], ['tofu', /tofu/i], ['curd', /curd|yogurt|dahi/i],
  ['greek yogurt', /greek/i], ['milk', /^milk|milk,/i], ['toned milk', /milk/i], ['almonds', /almond/i], ['cashews', /cashew/i], ['walnuts', /walnut/i],
  ['peanuts', /peanut|groundnut/i], ['handful of almonds', /almond/i], ['dates', /date/i], ['raisins', /raisin/i], ['chana', /chana|channa|chickpea|bengal gram/i],
  ['moong dal', /moong|mung|green gram/i], ['rajma', /rajma|kidney bean/i], ['soya chunks', /soy/i], ['brown rice', /brown rice|rice.*brown/i],
  ['white rice', /rice/i], ['quinoa', /quinoa/i], ['sweet potato', /sweet potato/i], ['chicken breast', /chicken.*breast/i], ['grilled chicken', /chicken/i],
  ['fish fry', /fish/i], ['prawns', /prawn|shrimp/i], ['salmon', /salmon/i], ['tuna', /tuna/i], ['eggs', /egg/i],
  // fruits and vegetables
  ['banana', /banana/i], ['apple', /^apple|apples/i], ['mango', /mango/i], ['papaya', /papaya/i], ['watermelon', /watermelon/i], ['orange', /orange/i],
  ['grapes', /grape/i], ['guava', /guava/i], ['pomegranate', /pomegranate/i], ['pineapple', /pineapple/i], ['chikoo', /chik+(o|u)|sapota|sapodilla/i],
  ['jamun', /jamun|java plum|black plum/i], ['litchi', /lit?chi|lychee/i], ['strawberries', /strawberr/i], ['blueberries', /blueberr/i], ['avocado', /avocado/i],
  ['cucumber', /cucumber/i], ['tomato', /tomato/i], ['carrot', /carrot/i], ['beetroot', /beet/i], ['broccoli', /broccoli/i], ['spinach', /spinach|palak/i],
  ['salad', /salad/i], ['sprouts', /sprout/i], ['corn', /corn/i], ['mushroom', /mushroom/i],
  // drinks
  ['chai', /tea|chai/i], ['masala chai', /tea|chai/i], ['black coffee', /coffee/i], ['cold coffee', /cold coffee/i], ['cappuccino', /cappuccino/i],
  ['latte', /latte/i], ['green tea', /green tea|tea/i], ['coconut water', /coconut water/i], ['nimbu pani', /lemon|nimbu|lime/i], ['orange juice', /orange juice/i],
  ['mango shake', /mango.*(shake|milk)/i], ['banana shake', /banana.*(shake|milk)/i], ['protein shake', /protein/i], ['coke', /cola/i], ['pepsi', /cola|pepsi/i],
  ['sprite', /lemon.lime|soda|sprite|carbonated/i], ['red bull', /energy drink|red bull/i], ['beer', /beer/i], ['buttermilk', /buttermilk|chaas/i], ['hot chocolate', /cocoa|chocolate/i],
  // supplements
  ['protein powder', /protein powder/i], ['whey protein', /whey/i], ['1 scoop whey', /whey/i], ['creatine', /creatine/i], ['mass gainer', /gainer|protein/i],
  // Italian
  ['pizza margherita', /pizza/i], ['pepperoni pizza', /pizza.*pepperoni|pepperoni/i], ['pasta alfredo', /alfredo/i], ['spaghetti bolognese', /bolognese|spaghetti.*meat/i],
  ['macroni', /macaroni/i], ['mac and cheese', /macaroni.*cheese/i], ['lasagna', /lasagna/i], ['risotto', /risotto/i], ['garlic bread', /garlic bread/i], ['tiramisu', /tiramisu/i],
  ['pasta arrabbiata', /arrabbiata|pasta.*tomato/i], ['penne pasta', /pasta|penne/i],
  // Chinese and Indo-Chinese
  ['fried rice', /fried rice/i], ['veg fried rice', /fried rice/i], ['hakka noodles', /hakka|noodle/i], ['chilli chicken', /chil+i chicken/i], ['manchurian', /manchurian/i],
  ['gobi manchurian', /manchurian/i], ['spring roll', /spring roll/i], ['schezwan noodles', /noodle/i], ['sweet and sour chicken', /sweet and sour/i], ['dim sum', /dim sum|dumpling/i],
  ['kung pao chicken', /kung pao/i], ['chow mein', /chow mein/i], ['hot and sour soup', /hot and sour/i], ['manchow soup', /manchow|soup/i],
  // Japanese and Korean
  ['sushi', /sushi/i], ['ramen', /ramen/i], ['miso soup', /miso/i], ['teriyaki chicken', /teriyaki/i], ['tempura', /tempura/i], ['onigiri', /onigiri|rice ball/i],
  ['kimchi', /kimchi/i], ['bibimbap', /bibimbap/i], ['korean fried chicken', /fried chicken/i], ['udon', /udon/i],
  // Thai and South-East Asian
  ['pad thai', /pad thai/i], ['green curry', /green curry/i], ['tom yum', /tom yum/i], ['thai red curry', /red curry/i], ['pho', /pho\b/i], ['nasi goreng', /nasi goreng|fried rice/i],
  ['satay', /satay/i], ['laksa', /laksa/i],
  // Mexican
  ['tacos', /taco/i], ['burrito', /burrito/i], ['quesadilla', /quesadilla/i], ['nachos', /nacho/i], ['guacamole', /guacamole/i], ['enchiladas', /enchilada/i], ['burrito bowl', /burrito/i],
  // Middle Eastern
  ['hummus', /hummus/i], ['falafel', /falafel/i], ['shawarma', /shawarma/i], ['chicken shawarma', /shawarma/i], ['pita bread', /pita/i], ['kebab', /kebab|kabab/i], ['baklava', /baklava/i],
  // American and fast food
  ['burger', /burger|hamburger/i], ['cheeseburger', /cheeseburger/i], ['big mac', /big mac/i], ['mcdonalds fries', /french fries|fries/i], ['french fries', /french fries|fries/i],
  ['fried chicken', /fried chicken|chicken.*fried/i], ['chicken nuggets', /nugget/i], ['hot dog', /hot ?dog|frankfurter/i], ['sandwich', /sandwich/i], ['club sandwich', /club|sandwich/i],
  ['pancakes', /pancake/i], ['waffles', /waffle/i], ['donut', /dough?nut/i], ['brownie', /brownie/i], ['cheesecake', /cheesecake/i], ['ice cream', /ice cream/i],
  ['milkshake', /milk ?shake/i], ['bagel', /bagel/i], ['croissant', /croissant/i], ['muffin', /muffin/i], ['cookies', /cookie/i], ['chocolate', /chocolate/i],
  ['potato chips', /chips|crisps/i], ['popcorn', /popcorn/i], ['caesar salad', /caesar/i], ['grilled sandwich', /sandwich/i], ['subway sandwich', /sandwich|sub/i],
  // continental and cafe
  ['scrambled eggs', /scrambled/i], ['eggs benedict', /benedict|egg/i], ['avocado toast', /avocado/i], ['granola', /granola/i], ['smoothie', /smoothie/i], ['soup', /soup/i],
  ['tomato soup', /tomato soup|soup.*tomato/i], ['mushroom soup', /mushroom soup|soup.*mushroom/i], ['steak', /steak|beef/i], ['fish and chips', /fish.*chips|fish/i],
  // casual phrasing and misspellings
  ['bowl of dal', /dal/i], ['a plate of biryani', /biryani/i], ['plate of chole bhature', /chole|bhatur/i], ['glass of milk', /milk/i], ['cup of tea', /tea|chai/i],
  ['katori rajma', /rajma|kidney/i], ['1 bowl curd', /curd|yogurt|dahi/i], ['half plate fried rice', /fried rice/i], ['3 egg omlette', /omelet/i], ['chiken curry', /chicken curry/i],
  ['dosaa', /dosa/i], ['samosaa', /samosa/i], ['panneer tikka', /paneer tikka/i], ['brinjal curry', /brinjal|eggplant|baingan/i], ['ladyfinger fry', /okra|bhindi|ladies? ?finger/i],
  ['curd rice with pickle', /curd rice|yogurt rice/i], ['2 slices bread', /bread/i], ['200ml milk', /milk/i], ['100g chicken breast', /chicken.*breast/i], ['banana shake 300ml', /banana.*(shake|milk)/i],
];

/**
 * Held out: written after the list above was tuned, and never tuned against. Its first score is the honest number.
 */
export const HOLDOUT: [string, RegExp][] = [
  ['methi paratha', /methi|fenugreek/i], ['onion paratha', /onion/i], ['makki di roti', /makki|maize|corn/i], ['sarson ka saag', /sarson|mustard/i],
  ['dum aloo', /dum aloo|potato/i], ['aloo matar', /pea|matar|potato/i], ['mix veg', /mix(ed)? veg/i], ['malai kofta', /kofta/i], ['navratan korma', /korma/i],
  ['chicken korma', /korma/i], ['fish curry', /fish curry/i], ['prawn curry', /prawn|shrimp/i], ['egg fried rice', /fried rice/i], ['mutton biryani', /mutton biryani/i],
  ['paneer bhurji', /paneer bhurji|paneer/i], ['soya chunks curry', /soy/i], ['lauki sabzi', /lauki|bottle gourd/i], ['tinda', /tinda|round gourd/i], ['karela', /karela|bitter gourd/i],
  ['arbi', /arbi|colocasia|taro/i], ['dhokla 4 pieces', /dhokla/i], ['khakhra', /khakhra/i], ['fafda', /fafda/i], ['handvo', /handvo/i], ['sol kadhi', /sol kadhi|kokum/i],
  ['kanda poha', /poha/i], ['sheera', /sheera|halwa/i], ['neer dosa', /dosa/i], ['set dosa', /dosa/i], ['onion uttapam', /uttapam|uthappam/i], ['vada sambar', /vada/i],
  ['tamarind rice', /tamarind rice|puliyogare|pulihora/i], ['tomato rice', /tomato rice/i], ['coconut rice', /coconut rice/i], ['chicken chettinad', /chettinad|chicken/i],
  ['parotta', /parotta|paratha|parantha/i], ['kothu parotta', /parotta|paratha|parantha/i], ['egg puff', /puff/i], ['banana chips', /banana chip/i], ['murukku', /murukku|chakli/i],
  ['rasam rice', /rasam/i], ['buttermilk 1 glass', /buttermilk|chaas/i], ['badam milk', /almond|badam/i], ['rose milk', /milk/i], ['jigarthanda', /jigarthanda|milk/i],
  ['aloo bonda', /bonda|vada/i], ['mirchi bajji', /bajji|bhaji|pakora|chilli/i], ['onion pakoda', /pakod|pakora|onion/i], ['bread pakora', /bread pakora|pakora/i],
  ['kachumber salad', /salad|kachumber/i], ['fruit salad', /fruit salad/i], ['sprouts salad', /sprout/i], ['boiled chana', /chana|chickpea/i], ['roasted chana', /chana|chickpea|gram/i],
  ['makhana', /makhana|fox ?nut|lotus seed/i], ['chikki', /chikki|brittle/i], ['til ladoo', /til|sesame/i], ['kaju katli', /kaju|cashew/i], ['soan papdi', /soan|papdi/i],
  ['peda', /peda/i], ['kulfi', /kulfi/i], ['falooda', /falooda|faluda/i], ['rabri', /rabri|rabdi/i], ['basundi', /basundi/i],
  ['2 egg omelette with bread', /omelet/i], ['bread omelette', /omelet|bread/i], ['peanut butter sandwich', /peanut butter/i], ['cheese sandwich', /cheese.*sandwich/i],
  ['veg burger', /burger/i], ['chicken burger', /chicken.*burger|burger/i], ['paneer wrap', /paneer|wrap|roll/i], ['egg roll', /egg roll/i], ['kathi roll', /kaathi|kathi|roll/i],
  ['corn flakes with milk', /corn ?flakes/i], ['oats with milk', /oat/i], ['overnight oats', /oat/i], ['chia pudding', /chia/i], ['granola bar', /granola/i],
  ['protein bar', /protein bar|bar/i], ['whey 2 scoops', /whey|protein/i], ['bcaa', /bcaa|amino/i], ['fish oil', /fish oil|oil, fish/i], ['multivitamin', /vitamin/i],
  ['americano', /coffee|americano/i], ['mocha', /mocha|coffee/i], ['iced tea', /iced tea/i], ['kombucha', /kombucha|tea/i], ['jaljeera', /jal ?jeera/i],
  ['sugarcane juice', /sugarcane|cane/i], ['apple juice', /apple juice/i], ['watermelon juice', /watermelon/i], ['amul kool', /milk/i], ['frooti', /mango/i],
  ['spaghetti carbonara', /carbonara|spaghetti/i], ['penne alfredo', /alfredo/i], ['farfalle pasta', /pasta|farfalle/i], ['minestrone', /minestrone/i], ['bruschetta', /bruschetta|bread/i],
  ['chicken fried rice', /chicken fried rice|fried rice/i], ['chilli paneer', /chil+i paneer|paneer/i], ['honey chilli potato', /potato/i], ['egg noodles', /noodle/i], ['wonton soup', /wonton|soup/i],
  ['california roll', /sushi|roll/i], ['katsu curry', /katsu|curry/i], ['gyoza', /gyoza|dumpling|momo/i], ['kimbap', /kimbap|gimbap|sushi|roll/i], ['tteokbokki', /tteok|rice cake/i],
  ['massaman curry', /massaman|curry/i], ['spring roll chicken', /spring roll/i], ['banh mi', /banh mi|sandwich/i], ['chicken quesadilla', /quesadilla/i], ['beef taco', /taco/i],
  ['grilled fish', /fish/i], ['roast chicken', /chicken.*roast/i], ['mashed potatoes', /mashed/i], ['baked beans', /baked beans/i], ['coleslaw', /coleslaw/i],
  ['greek salad', /greek salad|salad/i], ['tabbouleh', /tabbouleh|tabouli/i], ['pita with hummus', /pita|hummus/i], ['lamb kebab', /kebab|kabab|lamb/i], ['kunafa', /kunafa|knafeh|kanafeh/i],
];

/**
 * Second held-out list, written after both data batches and scored once before any further change. The honest figure.
 */
export const HOLDOUT2: [string, RegExp][] = [
  ['2 aloo parathas with curd', /aloo par|potato par/i], ['a bowl of rajma', /rajma|kidney/i], ['chicken curry and rice', /chicken curry/i], ['3 chapatis', /chapat|roti/i],
  ['paneer tikka masala', /paneer/i], ['veg korma', /korma/i], ['baingan bharta', /baingan|brinjal|eggplant/i], ['kadhai paneer', /paneer/i], ['moong dal halwa', /moong dal halwa/i],
  ['dal makhani with naan', /dal makhani/i], ['tandoori chicken 2 pieces', /tandoori chicken/i], ['fish tikka', /fish tikka/i], ['mutton rogan josh', /rog?h?an josh/i],
  ['chicken pulao', /pulao|pulav|biryani/i], ['curd 1 katori', /curd|yogurt|dahi/i], ['raita', /raita/i], ['boondi raita', /boondi raita/i], ['papad', /papad/i],
  ['green chutney', /chutney/i], ['pickle', /pickle/i], ['lemon pickle', /lemon pickle|pickle/i], ['onion salad', /onion|salad/i], ['cucumber raita', /raita/i],
  ['rava idli', /rava idli|semolina idli/i], ['podi idli', /idli/i], ['upma with chutney', /upma/i], ['medu vada with chutney', /vada/i], ['pongal vada', /pongal/i],
  ['puri bhaji', /poori|puri/i], ['aloo sabzi', /potato|aloo/i], ['egg biryani', /biryani/i], ['prawn biryani', /biryani/i], ['fish biryani', /biryani/i],
  ['chicken shawarma plate', /shawarma/i], ['falafel', /falafel/i], ['chicken wings', /wing/i], ['bbq chicken', /chicken/i], ['grilled paneer', /paneer/i],
  ['egg white omelette', /egg.*white|omelet/i], ['4 egg whites', /egg.*white/i], ['boiled eggs 3', /egg/i], ['half fry egg', /egg/i], ['egg sandwich', /egg sandwich/i],
  ['chicken sandwich', /chicken sandwich/i], ['veg sandwich', /sandwich/i], ['bombay sandwich', /sandwich/i], ['paneer sandwich', /paneer.*sandwich|sandwich/i],
  ['maggi with egg', /maggi|noodle/i], ['cup noodles', /noodle/i], ['schezwan fried rice', /fried rice/i], ['chilli chicken gravy', /chil+i chicken/i], ['dragon chicken', /chicken/i],
  ['veg momos 6', /momo/i], ['paneer momos', /momo/i], ['tandoori momos', /momo/i], ['pizza slice', /pizza/i], ['farmhouse pizza', /pizza/i],
  ['chicken pizza', /pizza/i], ['dominos garlic bread', /garlic bread/i], ['kfc bucket', /chicken/i], ['mcveggie', /burger/i], ['whopper', /burger|whopper/i],
  ['french fries medium', /fries|french fried/i], ['peri peri fries', /fries|french fried/i], ['coke zero', /cola|coke/i], ['diet coke', /cola|coke/i], ['sprite 500ml', /sprite|lemon/i],
  ['cold coffee with ice cream', /cold coffee/i], ['frappe', /frap|coffee/i], ['hot chocolate with milk', /cocoa|chocolate/i], ['masala milk', /milk/i], ['haldi doodh', /milk|turmeric/i],
  ['lassi glass', /lassi/i], ['mango lassi', /lassi/i], ['buttermilk', /buttermilk|chaas/i], ['tender coconut', /coconut water/i], ['orange', /orange/i],
  ['sweet lime', /lime|mosambi/i], ['mosambi juice', /mosambi|lime|orange/i], ['pear', /pear/i], ['kiwi', /kiwi/i], ['plum', /plum/i], ['custard apple', /custard apple|sugar.?apple/i],
  ['jackfruit', /jackfruit/i], ['dragon fruit', /dragon|pitaya/i], ['figs', /fig/i], ['dry fruits', /nut|almond|cashew|dry fruit|raisin|mixed/i], ['trail mix', /trail mix|nut/i],
  ['pumpkin seeds', /pumpkin/i], ['sunflower seeds', /sunflower/i], ['flax seeds', /flax|linseed/i], ['peanut butter 2 tbsp', /peanut butter/i], ['almond butter', /almond butter/i],
  ['brown bread toast', /bread/i], ['multigrain bread', /bread/i], ['white bread 2 slices', /bread/i], ['butter 10g', /butter/i], ['cheese slice', /cheese/i],
  ['mozzarella', /mozzarella/i], ['cheddar cheese', /cheddar/i], ['paneer 100g', /paneer/i], ['tofu 150g', /tofu/i], ['chicken thigh', /chicken.*thigh/i],
  ['mutton', /mutton|lamb|goat/i], ['pork chops', /pork/i], ['bacon', /bacon/i], ['sausage', /sausage/i], ['salami', /salami/i],
  ['rohu fish', /rohu/i], ['pomfret fry', /pomfret|fish/i], ['surmai', /surmai|mackerel|seer|vanjaram|fish/i], ['bangda fry', /bangda|mackerel|fish/i], ['crab curry', /crab/i],
  ['quinoa salad', /quinoa/i], ['sweet potato chaat', /sweet potato/i], ['corn chaat', /corn/i], ['aloo chaat', /chaat|potato/i], ['papdi chaat', /papdi|chaat/i],
  ['dahi puri', /puri|poori/i], ['samosa chaat', /samosa/i], ['kachori sabzi', /kachori/i], ['jalebi rabri', /jalebi|rabri/i], ['gulab jamun 2', /gulab jamun/i],
  ['rasgulla 2 pieces', /rasgul+a/i], ['kaju katli 3 pieces', /kaju/i], ['ice cream cup', /ice cream/i], ['chocolate cake slice', /chocolate cake|cake/i], ['pastry', /pastry|cake/i],
  ['brownie with ice cream', /brownie/i], ['cupcake', /cupcake|cake/i], ['pudding', /pudding/i], ['custard', /custard/i], ['fruit custard', /custard/i],
  ['dates 3', /date/i], ['granola bar', /granola/i], ['digestive biscuits', /digestive|biscuit|cookie|cracker/i], ['parle g', /biscuit|cookie|marie|glucose/i], ['marie biscuit', /marie/i],
  ['oreo', /oreo|sandwich|cookie/i], ['good day biscuits', /biscuit|cookie|butter/i], ['kurkure', /corn|puff|snack|cheese/i], ['lays chips', /chips|crisps/i], ['bhujia 1 handful', /bhujia/i],
];

/**
 * Final held-out list: written after every change above, scored once. Its first score is the figure reported to the
 * user; failures are kept as they were, not tuned away.
 */
export const FINAL: [string, RegExp][] = [
  ['had 2 dosas and filter coffee', /dosa/i], ['1 plate pav bhaji', /pav bhaji/i], ['3 idlis', /idli/i], ['a samosa', /samosa/i], ['bowl of maggi', /maggi|noodle/i],
  ['chicken lollipop', /lollipop|chicken/i], ['mutton biryani half plate', /mutton biryani/i], ['paneer kathi roll', /paneer/i], ['egg curry with rice', /egg curry/i], ['fish thali', /fish|thali/i],
  ['veg thali', /thali/i], ['south indian thali', /thali|meals/i], ['curd 200g', /curd|yogurt|dahi/i], ['2 bananas', /banana/i], ['an apple', /apple/i],
  ['handful of peanuts', /peanut/i], ['10 almonds', /almond/i], ['5 cashews', /cashew/i], ['3 walnuts', /walnut/i], ['spoon of ghee', /ghee/i],
  ['tablespoon honey', /honey/i], ['glass of orange juice', /orange juice/i], ['cup of green tea', /green tea/i], ['chai with 2 biscuits', /chai|tea/i], ['coffee with milk', /coffee/i],
  ['protien shake', /protein/i], ['whey protien', /whey|protein/i], ['creatin', /creatine/i], ['2 scoops of whey with milk', /whey|protein/i], ['oats 50g', /oat/i],
  ['brown rice 1 cup', /brown rice/i], ['chiken breast 150g', /chicken.*breast/i], ['grilled chiken', /chicken/i], ['paneer bhurji with 2 rotis', /paneer bhurji/i], ['soya chunks 50g', /soy/i],
  ['sprouts salad', /sprout/i], ['moong sprouts', /sprout|moong/i], ['boiled chana', /chana|chickpea/i], ['rajma rice', /rajma/i], ['dal chawal', /dal|rice/i],
  ['jeera aloo', /jeera aloo|potato|aloo/i], ['aloo gobi sabzi', /aloo gobi|cauliflower|potato/i], ['bhindi', /bhindi|okra/i], ['palak dal', /dal|spinach/i], ['methi dal', /dal|methi|fenugreek/i],
  ['sambar 1 bowl', /sambar/i], ['rasam', /rasam/i], ['curd rice', /curd rice/i], ['lemon rice', /lemon rice/i], ['vegetable pulao', /pulao|pulav/i],
  ['puliyogare', /tamarind rice|puliyogare/i], ['bisibelebath', /bisi ?bele/i], ['ragi mudde with saaru', /ragi/i], ['akki roti', /akki|rice roti/i], ['neer dosa 3', /dosa/i],
  ['appam with stew', /appam/i], ['puttu kadala', /puttu/i], ['kerala parotta with beef fry', /parotta/i], ['chicken stew', /stew/i], ['fish moilee', /fish|moilee/i],
  ['hyderabadi chicken biryani', /biryani/i], ['double ka meetha', /double ka meetha|shahi/i], ['irani chai', /chai|tea/i], ['osmania biscuit', /biscuit|cookie/i], ['haleem', /haleem/i],
  ['vada pav 2', /vada pav/i], ['misal', /misal/i], ['sabudana vada', /sabudana|sago/i], ['poha with sev', /poha/i], ['thalipeeth', /thalipeeth/i],
  ['dhokla', /dhokla/i], ['khaman', /khaman|dhokla/i], ['thepla with curd', /thepla/i], ['gujarati kadhi', /kadhi/i], ['dal baati', /baati|dal/i],
  ['dal baati churma', /baati|dal|churma/i], ['ker sangri', /ker|sangri/i], ['gatte ki sabzi', /gatte/i], ['pyaaz kachori', /kachori/i], ['mirchi vada', /mirchi|vada|bajji/i],
  ['chole kulche', /chole|kulcha|chana/i], ['amritsari kulcha', /kulcha/i], ['butter chicken with naan', /butter chicken/i], ['tandoori roti 2', /roti/i], ['lassi 1 glass', /lassi/i],
  ['litti', /litti/i], ['sattu sharbat', /sattu/i], ['momo 8 pieces', /momo/i], ['thukpa', /thukpa/i], ['chowmein', /chow ?mein|noodle/i],
  ['egg roll', /egg roll/i], ['kosha mangsho', /mangsho|mutton|curry/i], ['shorshe ilish', /ilish|hilsa|fish/i], ['rosogolla', /rasgul+a|rosogol+a/i], ['sandesh 2', /sandesh/i],
  ['chicken sandwich and coke', /chicken sandwich/i], ['veg burger with fries', /burger/i], ['margherita pizza 2 slices', /pizza/i], ['pasta in red sauce', /pasta|arrabbiata/i], ['white sauce pasta', /alfredo|pasta/i],
  ['garlic bread with cheese', /garlic bread/i], ['nachos with cheese', /nacho/i], ['chicken burrito', /burrito/i], ['taco 2', /taco/i], ['sushi 6 pieces', /sushi/i],
  ['ramen bowl', /ramen/i], ['pad thai', /pad thai/i], ['thai green curry with rice', /green curry/i], ['dimsums', /dim ?sum|dumpling|momo/i], ['fried rice and manchurian', /fried rice/i],
  ['schezwan chicken', /chicken|schezwan/i], ['hot and sour soup', /hot and sour/i], ['sweet corn soup', /corn soup|sweet corn/i], ['tomato soup', /tomato soup/i], ['clear soup', /soup|broth/i],
  ['oatmeal', /oat/i], ['muesli with curd', /muesli/i], ['granola with milk', /granola/i], ['peanut butter toast', /peanut butter/i], ['avocado toast', /avocado/i],
  ['scrambled eggs on toast', /scrambled/i], ['eggs and bacon', /egg/i], ['pancakes with maple syrup', /pancake/i], ['waffle', /waffle/i], ['french toast', /french toast/i],
  ['croissant', /croissant/i], ['donut', /dough?nut/i], ['chocolate chip cookie', /cookie/i], ['brownie', /brownie/i], ['cheesecake slice', /cheesecake/i],
  ['ice cream 2 scoops', /ice cream/i], ['kulfi', /kulfi/i], ['gulab jamun', /gulab jamun/i], ['kheer bowl', /kheer/i], ['gajar ka halwa', /carrot halwa|gajar/i],
  ['dark chocolate 2 squares', /dark|chocolate/i], ['dairy milk', /chocolate/i], ['kitkat', /kit ?kat|wafer|chocolate/i], ['5 star', /chocolate|caramel|candy|bar/i], ['snickers', /snickers|chocolate|bar/i],
  ['red bull', /red bull|energy/i], ['monster energy', /monster|energy/i], ['gatorade', /gatorade|sports|electrolyte/i], ['coconut water', /coconut water/i], ['nimbu soda', /lime|lemon|soda/i],
  ['beer 1 pint', /beer/i], ['glass of wine', /wine/i], ['whisky 60ml', /whisk(e)?y|spirit|distilled/i], ['vodka', /vodka|spirit|distilled/i], ['rum and coke', /rum|spirit|distilled/i],
];
