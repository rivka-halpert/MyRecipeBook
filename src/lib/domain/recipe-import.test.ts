import { describe, expect, it } from "vitest";
import {
  cleanText,
  extractRecipeFromHtml,
  parseDuration,
  parseIngredientLine,
  parseYield,
} from "./recipe-import";

const page = (jsonLd: unknown, head = "") =>
  `<!doctype html><html><head>${head}<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body></body></html>`;

describe("parseIngredientLine", () => {
  it.each([
    ["2 כוסות קמח", { quantity: "2", unit: "כוסות", name: "קמח" }],
    ["1/2 כוס סוכר", { quantity: "1/2", unit: "כוס", name: "סוכר" }],
    ["1 1/2 כפות שמן זית", { quantity: "1 1/2", unit: "כפות", name: "שמן זית" }],
    ["½ כפית מלח", { quantity: "½", unit: "כפית", name: "מלח" }],
    ["200 גרם שוקולד מריר", { quantity: "200", unit: "גרם", name: "שוקולד מריר" }],
    ['1 ק"ג כרעיים', { quantity: "1", unit: 'ק"ג', name: "כרעיים" }],
    ["3 ביצים", { quantity: "3", unit: "", name: "ביצים" }],
    ["2-3 שיני שום", { quantity: "2-3", unit: "שיני", name: "שום" }],
    ["חצי כוס מים", { quantity: "1/2", unit: "כוס", name: "מים" }],
    ["מלח ופלפל לפי הטעם", { quantity: "", unit: "", name: "מלח ופלפל לפי הטעם" }],
    ["2 cups all-purpose flour", { quantity: "2", unit: "cups", name: "all-purpose flour" }],
    ["1 tbsp olive oil", { quantity: "1", unit: "tbsp", name: "olive oil" }],
    ["2 lemons", { quantity: "2", unit: "", name: "lemons" }],
    ["1.5 ליטר מים", { quantity: "1.5", unit: "ליטר", name: "מים" }],
    ["1.5 (כוס וחצי) כוסות אורז לבן", { quantity: "1.5", unit: "כוסות", name: "אורז לבן (כוס וחצי)" }],
    ["2 +1/3 (שתי כוסות ושליש) מים רותחים", { quantity: "2 1/3", unit: "", name: "מים רותחים (שתי כוסות ושליש)" }],
  ])("parses %s", (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected);
  });

  it("decodes entities and strips tags", () => {
    expect(parseIngredientLine("<b>2</b> כוסות &quot;קמח תופח&quot;")).toEqual({
      quantity: "2",
      unit: "כוסות",
      name: '"קמח תופח"',
    });
  });
});

describe("parseDuration / parseYield", () => {
  it.each([
    ["PT20M", 20],
    ["PT1H30M", 90],
    ["P0DT2H0M", 120],
    ["PT45M30S", 46],
    [15, 15],
    ["PT0M", null],
    ["soon", null],
  ])("duration %s → %s", (v, expected) => expect(parseDuration(v)).toBe(expected));

  it.each([
    [4, 4],
    ["6", 6],
    ["4 מנות", 4],
    [["8", "8 servings"], 8],
    ["6-8 servings", 6],
    ["לא ידוע", null],
  ])("yield %s → %s", (v, expected) => expect(parseYield(v)).toBe(expected));
});

describe("cleanText", () => {
  it("strips HTML and decodes entities", () => {
    expect(cleanText("<p>מחממים&nbsp;תנור ל&#8209;180&deg;</p>")).toBe("מחממים תנור ל‑180°");
  });
});

describe("extractRecipeFromHtml", () => {
  it("reads a plain schema.org Recipe", () => {
    const html = page({
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: "עוגת שוקולד",
      description: "עוגה &amp; אהבה",
      image: ["/img/cake.jpg"],
      prepTime: "PT15M",
      cookTime: "PT40M",
      recipeYield: "12 פרוסות",
      recipeIngredient: ["2 כוסות קמח", "1 כוס סוכר", "3 ביצים"],
      recipeInstructions: [
        { "@type": "HowToStep", text: "מערבבים את היבשים." },
        { "@type": "HowToStep", text: "אופים 40 דקות." },
      ],
    });
    const r = extractRecipeFromHtml(html, "https://example.co.il/recipes/cake")!;
    expect(r).toMatchObject({
      title: "עוגת שוקולד",
      description: "עוגה & אהבה",
      imageUrl: "https://example.co.il/img/cake.jpg",
      preparationTime: 15,
      cookingTime: 40,
      servings: 12,
      steps: ["מערבבים את היבשים.", "אופים 40 דקות."],
      structured: true,
    });
    expect(r.ingredients).toHaveLength(3);
    expect(r.ingredients[0]).toEqual({ quantity: "2", unit: "כוסות", name: "קמח" });
  });

  it("finds a Recipe inside @graph with @type arrays, sections and ImageObject", () => {
    const html = page({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", name: "אתר" },
        {
          "@type": ["Recipe", "NewsArticle"],
          name: "שקשוקה",
          image: { "@type": "ImageObject", url: "https://cdn.example.com/s.jpg" },
          totalTime: "PT30M",
          prepTime: "PT10M",
          recipeYield: 4,
          recipeIngredient: ["4 ביצים"],
          recipeInstructions: [
            {
              "@type": "HowToSection",
              name: "הרוטב",
              itemListElement: [{ "@type": "HowToStep", text: "מטגנים בצל." }],
            },
            { "@type": "HowToSection", name: "הגשה", itemListElement: [{ "@type": "HowToStep", text: "שוברים ביצים." }] },
          ],
        },
      ],
    });
    const r = extractRecipeFromHtml(html, "https://example.com/a")!;
    expect(r.title).toBe("שקשוקה");
    expect(r.imageUrl).toBe("https://cdn.example.com/s.jpg");
    expect(r.preparationTime).toBe(10);
    expect(r.cookingTime).toBe(20); // totalTime − prepTime
    expect(r.steps).toEqual(["הרוטב:", "מטגנים בצל.", "הגשה:", "שוברים ביצים."]);
  });

  it("splits instructions given as one HTML string", () => {
    const html = page({
      "@type": "Recipe",
      name: "סלט",
      recipeInstructions: "<ol><li>חותכים ירקות</li><li>מתבלים</li></ol>",
    });
    expect(extractRecipeFromHtml(html, "https://x.com")!.steps).toEqual(["חותכים ירקות", "מתבלים"]);
  });

  it("splits steps separated by the invalid </br> tag and strips their numbers", () => {
    const html = page({
      "@type": "Recipe",
      name: "שוקיים",
      recipeInstructions:
        "1. במחבת רחבה &#40;סוטאז&#96;&#41; מטגנים בצל.</br>2. מבשלים שעה וחצי.</br>3. צולים 5-10 דקות על 180 מעלות.</br>4. מגישים.",
    });
    expect(extractRecipeFromHtml(html, "https://x.co.il")!.steps).toEqual([
      "במחבת רחבה (סוטאז') מטגנים בצל.",
      "מבשלים שעה וחצי.",
      "צולים 5-10 דקות על 180 מעלות.",
      "מגישים.",
    ]);
  });

  it("splits numbered steps written on one line, without breaking numbers inside a step", () => {
    const html = page({
      "@type": "Recipe",
      name: "עוגה",
      recipeInstructions: "1. מחממים תנור ל-180 מעלות. 2. מערבבים 3 ביצים עם 2 כוסות קמח. 3. אופים 40 דקות.",
    });
    expect(extractRecipeFromHtml(html, "https://x.co.il")!.steps).toEqual([
      "מחממים תנור ל-180 מעלות.",
      "מערבבים 3 ביצים עם 2 כוסות קמח.",
      "אופים 40 דקות.",
    ]);
  });

  it("skips invalid JSON-LD blocks and uses the valid one", () => {
    const html = `<script type="application/ld+json">{ broken</script>${page({ "@type": "Recipe", name: "מרק" })}`;
    expect(extractRecipeFromHtml(html, "https://x.com")!.title).toBe("מרק");
  });

  it("falls back to Open Graph metadata when there is no Recipe data", () => {
    const html = `<html><head>
      <meta property="og:title" content="פשטידת ירקות &#8211; הבלוג">
      <meta property="og:description" content="פשטידה קלה">
      <meta content="/p.jpg" property="og:image">
      </head></html>`;
    expect(extractRecipeFromHtml(html, "https://blog.example.com/post")).toEqual({
      title: "פשטידת ירקות – הבלוג",
      description: "פשטידה קלה",
      imageUrl: "https://blog.example.com/p.jpg",
      preparationTime: null,
      cookingTime: null,
      servings: null,
      ingredients: [],
      steps: [],
      structured: false,
    });
  });

  it("takes amounts from the visible list when the structured data has names only", () => {
    const list = `
      <ul>
        <li class='item'><bdi><a href='/p/1'>שוק עוף</a></bdi>&nbsp;-&nbsp;<span><b>10</b> <mark>גדלים ממוצעים</mark> - <span>סה"כ</span> (500 גרם)</span><div class='remark'><i class='icon'>&#xf05a;</i>ללא עור</div></li>
        <li class='item'><bdi>בצל</bdi>&nbsp;-&nbsp;<span><mark>יחידה גדולה</mark> (322 גרם)</span></li>
        <li class='item'><bdi>גזרים</bdi>&nbsp;-&nbsp;<span><b>2&frac12;</b> <mark>יחידות בינוניות</mark> ללא קליפה</span></li>
        <li class='item'><bdi>פפריקה</bdi>&nbsp;-&nbsp;<span><mark>כפית שטוחה</mark></span><div class='remark'>מתוקה</div></li>
        <li class='item'><bdi>רוטב צ&#96;ילי מתוק</bdi>&nbsp;-&nbsp;<span><b>2</b> <mark>כפות</mark> - סה"כ (20 גרם)</span></li>
      </ul>
      <ul><li>תפריט - ראשי</li><li>צור קשר</li></ul>`;
    const html = page(
      {
        "@type": "Recipe",
        name: "שוקיים בסילאן",
        recipeIngredient: ["שוק עוף מבושלת", "בצל מבושל", "גזר", "פפריקה", "רוטב צ%60ילי מתוק"],
      },
      list,
    );
    expect(extractRecipeFromHtml(html, "https://x.co.il")!.ingredients).toEqual([
      { quantity: "10", unit: "", name: "שוק עוף (גדלים ממוצעים, 500 גרם, ללא עור)" },
      { quantity: "1", unit: "יחידה גדולה", name: "בצל (322 גרם)" },
      { quantity: "2½", unit: "יחידות בינוניות", name: "גזרים (ללא קליפה)" },
      { quantity: "1", unit: "כפית שטוחה", name: "פפריקה (מתוקה)" },
      { quantity: "2", unit: "כפות", name: "רוטב צ'ילי מתוק (20 גרם)" },
    ]);
  });

  it("keeps the structured ingredients when they already have amounts", () => {
    const html = page({ "@type": "Recipe", name: "x", recipeIngredient: ["2 כוסות קמח", "1 כוס סוכר"] },
      "<ul><li>קמח - 3 כוסות</li><li>סוכר - כוס</li><li>מלח - כפית</li></ul>");
    expect(extractRecipeFromHtml(html, "https://x.com")!.ingredients[0]).toEqual({ quantity: "2", unit: "כוסות", name: "קמח" });
  });

  it("fixes URL-encoded and backtick gereshes in names", () => {
    expect(cleanText("רוטב צ%60ילי")).toBe("רוטב צ'ילי");
    expect(cleanText("ג`ינג`ר")).toBe("ג'ינג'ר");
    expect(cleanText("100%")).toBe("100%");
  });

  it("returns null for a page with nothing usable", () => {
    expect(extractRecipeFromHtml("<html><body>hi</body></html>", "https://x.com")).toBeNull();
  });
});
