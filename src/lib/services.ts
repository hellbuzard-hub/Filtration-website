// Every service on the website, by kind of place. Pure data: safe in client code.
//
// Rules for this text, so it stays true and within Ohio rules:
// - Two owners do every visit. No staff, clients, certificates or guarantees are claimed.
// - Say what we do ("vacuumed", "changed on March 7"), never what it does for health, germs or allergies.
// - No sanitizing, mold treatment, ozone, smoke alarm, refrigerant, wiring or pipe work.
// - A maker's manual comes first. If it keeps a step for a technician, we leave that step.
// - Only plans have set prices. Everything else is "by consultation".
// - A service is here because a maker, a rule or a paying market asks for it, and it fits a filter company.
// - "planned" means we can't start yet: a license answer, insurance, training or a test is still missing.
//   Planned services come last in each group. Change one to "consultation" only when its conditions are met.

export type Service = {
  /** The anchor on /services and the choice on /request. */
  id: string;
  name: string;
  summary: string;
  /** What happens on a visit, in order. */
  steps: readonly string[];
  /** What the customer has afterwards. */
  includes: readonly string[];
  often: string;
  /** Why the job needs doing. Only what a maker, a rule or an official source says. */
  why?: string;
  /** Where "why" comes from. Left out when the only copy is on another company's manual site. */
  source?: { name: string; url: string };
  /** What we don't do, where a customer could expect it. */
  note?: string;
  offer: "plan" | "consultation" | "planned";
  /** Also listed on the home page. */
  featured?: true;
};

export type ServiceGroup = {
  id: "homes" | "hospitality" | "industrial";
  name: string;
  /** For search engines. */
  audience: string;
  intro: string;
  services: readonly Service[];
};

export const PILLARS = [
  {
    name: "We watch",
    body: "Small sensors on larger filters will show us when one is loading up, so we can come before the next routine visit. This is planned: we test the sensors first.",
  },
  {
    name: "We record",
    body: "On home Reserve, hotel plans and industrial visits, each filter gets a dated line: what it is, when it was changed and when it's next due.",
  },
  {
    name: "We look after what you own",
    body: "Cooler coils, dryers and purifiers collect dust too. The machine stays yours, and we clean the parts we can reach on the same visit.",
  },
] as const;

export const STANDARD = [
  "One of the owners comes to every visit. You always know who is at the door.",
  "At a business, we agree in writing what we will touch and what we won't before the first visit.",
  "We agree the day with you first and tell you when we're on the way.",
  "We wear shoe covers in homes and put a cloth under anything we open.",
  "We write the date on each filter where the next person can read it.",
  "We take the old filters and packaging with us.",
  "We take photos only with your OK, and never of guests, residents or their things.",
  "When your visit comes with a record, it says what we did, what we skipped and why. We don't diagnose equipment or promise savings, cleaner air or a passed inspection.",
  "If we find something we don't do, we show you and tell you who to call.",
  "Two of us do all the work, so we take on a few new places at a time. If we can't start soon, we say so first.",
] as const;

export const SERVICE_GROUPS: readonly ServiceGroup[] = [
  {
    id: "homes",
    name: "Homes",
    audience: "Homeowners",
    intro: "Every filter in the house, changed on time by one of the owners.",
    services: [
      {
        id: "home-filters",
        featured: true,
        name: "Scheduled filter service",
        summary: "Furnace and air conditioning filters changed every three months, in the right size and rating.",
        steps: [
          "We measure the filter slot on the first visit, because the size printed on an old filter isn't always the right one.",
          "We switch the system off at the thermostat, slide the old filter out onto a cloth and bag it.",
          "We wipe the grille or slot and fit the new filter with its arrow pointing the way the air moves.",
          "We check for gaps, write the date on the frame and switch the system back on.",
        ],
        includes: ["Filters and labor in one price", "Skip, move or pause a visit any time", "No cancellation fee"],
        often:
          "Every three months. A 1-inch filter that loads up fast can need changing sooner, and we show you how to check it in between.",
        why: "Carrier generally recommends changing air filters about every three months, depending on the type of filter, how much the system runs and the home.",
        source: {
          name: "Carrier",
          url: "https://www.carrier.com/us/en/residential/hvac-resources/furnaces/changing-furnace-filters/",
        },
        note: "Own a rental? We can come between guests or tenants and send you dated photos of the work. You tell the tenant first.",
        offer: "plan",
      },
      {
        id: "whole-home-filters",
        featured: true,
        name: "Whole-home filter care",
        summary:
          "On the first visit we find every filter in the house, measure it and label it. After that, whatever is due gets changed on your regular visit.",
        steps: [
          "On the first visit we walk through the house with you: furnace, air conditioner, refrigerator, water filters, range hood and purifiers.",
          "We write down each model and size and put a small label with the due date by each filter.",
          "You see the price of each part before we fit it.",
          "On later visits we change whatever is due and bring the list up to date.",
        ],
        includes: [
          "One list of every filter, with sizes and due dates",
          "Refrigerator and drinking water filters",
          "Range hood filters",
          "Air purifiers you own wiped down and vacuumed, with the right filter fitted when it's due",
        ],
        often: "One walk through the house, then on your regular visits.",
        why: "Whirlpool says to replace a refrigerator water filter every six months, when the light comes on, or as needed.",
        source: {
          name: "Whirlpool",
          url: "https://producthelp.whirlpool.com/Refrigeration/Water_Filter_Information/Installation_Support/When_to_Change_the_Water_Filter",
        },
        note: "For water filters we confirm your county's rules before the first change. New pipework is a job for your plumber. We don't repair purifiers.",
        offer: "consultation",
      },
      {
        id: "dryer-vent",
        name: "Dryer vent cleaning",
        summary: "On a filter visit, we clean the vent of an electric dryer, from the dryer to the outside flap.",
        steps: [
          "We unplug the dryer, move it out and take a photo of the vent.",
          "We brush the duct from the dryer to the outside flap and vacuum out the lint.",
          "We put the dryer back, run it and check that the flap outside opens.",
        ],
        includes: [
          "Photos before and after",
          "The date added to your home's list",
          "Damaged or crushed duct pointed out",
        ],
        often: "At least every two years, and more often with heavy use.",
        why: "A Whirlpool dryer manual says to clean the exhaust vent at least every two years, and more often depending on use.",
        note: "We don't work on gas dryers, roof vents or damaged duct.",
        offer: "planned",
      },
    ],
  },
  {
    id: "hospitality",
    name: "Hotels and restaurants",
    audience: "Hotels, inns, restaurants and event venues",
    intro:
      "The filters in your rooms, public areas and kitchen, and the dusty machines beside them, planned around your guests.",
    services: [
      {
        id: "guest-room-filters",
        featured: true,
        name: "Guest room filter service",
        summary:
          "The filter in every guest room's heating and cooling unit, under-window (PTAC) or window type, changed or cleaned room by room and planned around your occupancy.",
        steps: [
          "The evening before, your front desk sends us the list of vacant rooms.",
          "We knock, hang a card on the door and put a cloth under the unit.",
          "A paper filter is changed and dated. A washable one is cleaned the way its maker allows, dried and put back.",
          "We leave the room as we found it and mark the door off the list.",
          "Before we leave, we go through the list with your manager: what's done, what's left and anything you should see.",
        ],
        includes: [
          "A dated list of every door: done, or skipped and why",
          "No occupied room entered without your staff",
          "Every key and code signed out and back in",
          "Can be added to your quote: dusting vent and bathroom fan covers, and extra changes while a floor is being renovated",
        ],
        often:
          "Every three months. The maker's schedule is often monthly, so your own staff clean the filters in the months between.",
        why: "GE's care schedule for its under-window room units lists filter cleaning every month.",
        source: {
          name: "GE Appliances",
          url: "https://products.geappliances.com/appliance/gea-support-search-content?contentId=38578",
        },
        note: "You can start with a paid trial of 5 to 10 easy-to-reach units, at a price we agree first. Nothing carries on unless you want it to.",
        offer: "consultation",
      },
      {
        id: "public-area-filters",
        featured: true,
        name: "Public area filters",
        summary:
          "The filters behind your lobby, corridors, breakfast room, meeting rooms and offices, changed on the same visit as the guest rooms.",
        steps: [
          "On the first visit we find each unit that serves a public area and write down its filter size and rating.",
          "We agree quiet hours with you, so no guest walks past an open unit.",
          "Your team switches the unit off. We change the filter, check that it fits tight and write the date on it.",
          "The grille is wiped down and the old filter leaves with us.",
        ],
        includes: [
          "One list of every public area filter",
          "The date on each filter and on your list",
          "No separate trip",
        ],
        often: "Every three months, with a look by your own staff in between.",
        why: "Trane's manual for its fan-coil units asks for the air filters to be inspected every month and changed or cleaned at least twice a year.",
        note: "We work on units we can reach from inside. Rooftop units stay with your heating and cooling company.",
        offer: "consultation",
      },
      {
        id: "restaurant-air-filters",
        featured: true,
        name: "Restaurant air filters",
        summary: "The air filters that serve your kitchen and dining room, changed before you open or after you close.",
        steps: [
          "On the first visit we find the filters we can reach from indoors or from the ground and write down each size.",
          "We come before opening or after closing and cover the surfaces under each unit.",
          "We change each filter, check that it fits tight and write the date on it.",
          "You get the service log, and the old filters leave with us.",
        ],
        includes: [
          "Filters and labor in one price",
          "A dated service log for your records",
          "Water filters on the same visit, priced per filter",
        ],
        often: "Every three months. Ask us if a busy kitchen needs it more often.",
        why: "Ohio's food code says air ducts are to be cleaned and filters changed so they don't become a source of dust and dirt.",
        source: {
          name: "Ohio Administrative Code 3717-1-06.4",
          url: "https://codes.ohio.gov/ohio-administrative-code/rule-3717-1-06.4",
        },
        note: "Rooftop units stay with your heating and cooling company. We can replace worn hood filters, but cleaning the hood stays with your hood company. For water filters we confirm your county's rules before the first change.",
        offer: "plan",
      },
      {
        id: "cooler-coils",
        featured: true,
        name: "Kitchen and bar cooler coils",
        summary:
          "Reach-in, prep and bar coolers pull air through a coil that collects dust and grease. We brush and vacuum it on your filter visit.",
        steps: [
          "We read the label and the cleaning page of the manual for each cooler first.",
          "We agree a quiet time with your kitchen, unplug the cooler and cover the food and prep surfaces nearby.",
          "We brush along the fins, never across them, and vacuum up what comes loose.",
          "We plug the cooler back in and check that it's running before we move on.",
        ],
        includes: [
          "Photos before and after",
          "A dated note for each cooler",
          "Your staff shown what to check in between",
        ],
        often:
          "Every three months on our side. The maker may ask for every month, so we show your staff the quick version for the months between.",
        why: "True's manual for one of its bar coolers says the coil collects dirt and needs cleaning every 30 days.",
        note: "For coolers that unplug and whose manual allows it. We use no water or chemicals and don't work on the cooling system.",
        offer: "consultation",
      },
      {
        id: "beverage-water-filters",
        name: "Coffee, ice and drinking water filters",
        summary:
          "The water filters behind the breakfast bar, the bar and the kitchen, found, labeled and changed on time.",
        steps: [
          "We find every cartridge and write down its model and the date it was last changed.",
          "We close the valve, change the cartridge and watch for drips when the water is back on.",
          "We flush the line the way the cartridge maker says.",
          "Each filter gets a label with the date and a line on your list.",
        ],
        includes: [
          "One list of models and due dates",
          "Bottle filler and water cooler filters too",
          "A service record for each filter",
        ],
        often: "By date or by gallons, whichever the cartridge maker says.",
        why: "Everpure, which makes water filters for commercial kitchens, says to replace its submicron cartridges at least every six months, and sooner if the gauge or the rated gallons say so.",
        source: {
          name: "Pentair Everpure",
          url: "https://www.pentair.com/en-us/education-support/frequently-asked-questions/foodservice-faqs.html",
        },
        note: "We confirm your county's rules before we change the first one. New heads and tubing are a job for your plumber.",
        offer: "consultation",
      },
      {
        id: "laundry-lint",
        name: "Laundry lint care",
        summary: "We vacuum the lint area that opens by hand, and the floor, wall and grilles around your dryers.",
        steps: [
          "Your staff switch the dryers off, and we wait until they're cool.",
          "We open the lint area that opens by hand and vacuum it out.",
          "We vacuum the floor behind the dryers, the wall and the grilles around them.",
          "We look over the hoses we can see and point out any that are crushed.",
        ],
        includes: ["A dated record for each dryer", "Done on your filter visit, not a separate trip"],
        often: "Every three months, beside the daily cleaning your staff do.",
        why: "Speed Queen's manual for its JC75CE dryer says to clean out the lint compartment every day.",
        note: "Your staff still clean the lint screens. The inside of the dryer and the exhaust duct are jobs for a dryer or duct company.",
        offer: "consultation",
      },
      {
        id: "room-unit-care",
        name: "Room unit care",
        summary: "We clean the room side of the heating and cooling units in your guest rooms, a few rooms at a time.",
        steps: [
          "We read your model's manual first and only do the steps it leaves to the owner.",
          "We switch the unit off, unplug it and put a cloth underneath.",
          "We clean the cover and the washable screen and vacuum the face of the coil with a soft brush.",
          "We put everything back, switch the unit on and note the room number.",
        ],
        includes: ["A list by room number", "Your manager told about any unit that needs more"],
        often: "Once or twice a year for each unit, as its maker asks.",
        why: "GE's care schedule for its under-window room units lists the room cabinet and the indoor coil every six months.",
        source: {
          name: "GE Appliances",
          url: "https://products.geappliances.com/appliance/gea-support-search-content?contentId=38578",
        },
        note: "For hotels with up to 50 rooms. If the maker wants a technician for a step, we tell you and leave it.",
        offer: "planned",
      },
      {
        id: "ice-machine-care",
        name: "Ice machine care",
        summary: "Ice machines emptied and descaled by the maker's instructions, with a dated record.",
        steps: [
          "We switch the machine off and empty the bin.",
          "We run the descaler your maker approves through the machine.",
          "We wash the bin, the removable parts and the air filter.",
          "Your staff do the sanitizing step, and the first ice is thrown away.",
        ],
        includes: ["A dated record for each machine", "The maker's own steps, in the maker's order"],
        often: "Twice a year.",
        why: "A Manitowoc ice machine manual asks for maintenance at least once every six months.",
        note: "We don't repair machines, open the cooling system or work on water-cooled machines.",
        offer: "planned",
      },
    ],
  },
  {
    id: "industrial",
    name: "Industrial sites",
    audience: "Plants, warehouses, offices and property managers",
    intro: "One visit for the whole building, and a log of what was changed and when.",
    services: [
      {
        id: "industrial-visits",
        featured: true,
        name: "Industrial service",
        summary: "Up to 100 air filters changed in one visit every three months, with a service log.",
        steps: [
          "Before the first visit we go through your filters with you: sizes, ratings, places and how to reach them.",
          "Two of us come at the agreed time, sign in and follow your site's safety rules.",
          "Your team switches each unit off before we open it.",
          "We change each filter, check that it sits tight and write the date on it.",
          "You get the service log, and the old filters leave with us.",
        ],
        includes: [
          "Filters and labor in one price",
          "A dated service log of every visit, for your records",
          "Water, bottle filler and kitchen filters on the same visit, priced per filter",
          "One labeled set of spares kept at your site if you ask for it, at a price we agree first",
          "Billed after the work is done",
        ],
        often: "Every three months.",
        why: "ASHRAE's checklist has building staff confirm filter fit and seal every quarter, and replace any filter past its pressure limit.",
        source: {
          name: "ASHRAE",
          url: "https://www.ashrae.org/file%20library/technical%20resources/ieq%20resources/iaq-preventive-maintenance-checklist.pdf",
        },
        note: "For water filters we confirm your county's rules before the first change. We change the filters we can reach from indoors or from the ground: rooftop units stay with your heating and cooling company. We don't take away paint booth filters.",
        offer: "plan",
      },
      {
        id: "building-filter-map",
        featured: true,
        name: "Building filter map",
        summary:
          "We walk your building once and list up to 30 filters we can safely reach, so nobody has to hunt for them again.",
        steps: [
          "We walk the building with someone who knows it.",
          "For each filter we write down the size, rating, place and how to get to it.",
          "We put a label at each filter.",
          "You get a one-page map and a list, and both are yours to keep.",
        ],
        includes: ["Wrong sizes and loose fits noted", "A list of the ones we couldn't reach"],
        often: "Once.",
        why: "Camfil, a large filter maker, starts its own service the same way: a survey of the building and a list of its equipment and filters.",
        offer: "consultation",
      },
      {
        id: "filter-fit",
        name: "Filter fit and seal",
        summary:
          "A loose filter lets air slip past it. We check the size of each large filter and close small gaps with gasket or clips.",
        steps: [
          "We measure each large filter and the frame it sits in.",
          "Where air can slip past, we show you first. With your OK we close small gaps with removable clips, or with gasket on the filter itself.",
          "We take photos before and after and write down the right size.",
        ],
        includes: ["The right size confirmed for the next order", "A photo of any frame that looks bent or loose"],
        often: "Once for each group of filters, then a look on your regular visits.",
        why: "ASHRAE's checklist has building staff confirm every quarter that each filter fits and seals, so air can't slip past it.",
        source: {
          name: "ASHRAE",
          url: "https://www.ashrae.org/file%20library/technical%20resources/ieq%20resources/iaq-preventive-maintenance-checklist.pdf",
        },
        note: "Nothing we add is fixed to the unit, and we don't cut, drill or rebuild frames. If the frame is wrong, we tell you who to call.",
        offer: "consultation",
      },
      {
        id: "cabinet-filters",
        name: "Control cabinet and machine filters",
        summary:
          "The small filter pads on the outside of control cabinets, drives and machine tools, changed and logged.",
        steps: [
          "We list every cabinet, drive and machine tool with a filter pad on the outside.",
          "We unclip the grille, fit the pad the cabinet's maker names and vacuum the grille.",
          "Each cabinet is marked off on the list with the date.",
        ],
        includes: ["Pads included", "Every cabinet on one list"],
        often: "On your regular visits. How often depends on how dusty the spot is, and we agree it for each cabinet.",
        why: "Rittal, which makes control cabinets, says their filter mats may need care anywhere from weekly to once a year, depending on the dust.",
        source: {
          name: "Rittal",
          url: "https://www.rittal.com/us_en/apps/download/img/uploads/US1115-WP-TR%20Filter%20Systems%20in%20Enclosure%20Climate%20Control.pdf",
        },
        note: "Outside grilles only. We don't open cabinet doors.",
        offer: "consultation",
      },
      {
        id: "plant-filter-watch",
        name: "Filter Watch sensors",
        summary:
          "Sensors on dust collectors and large air handlers will show the pressure across the filter, so it gets changed on the reading and not the calendar.",
        steps: [
          "We fit pressure sensors at ports that are already there.",
          "We set the change point the filter's maker recommends.",
          "When an air handler passes that point, we get a message and agree a time with you to change the filter. For a dust collector we send you the reading, and its service company changes the cartridges.",
          "Each month you get a report, and you can export the pressure log.",
        ],
        includes: ["Sensors we own, fit and look after", "Planned to run without your network"],
        often: "Readings through the day, one report a month.",
        why: "Donaldson, which makes dust collectors, says to change the filters when the pressure drop passes the maker's limit, not because they look dirty.",
        source: {
          name: "Donaldson",
          url: "https://www.donaldson.com/en/resources/technical-articles/6-tips-properly-maintaining-dust-collector/",
        },
        note: "We test the sensors first, then start with one plant. We stay out of areas with explosive dust.",
        offer: "planned",
      },
    ],
  },
];
