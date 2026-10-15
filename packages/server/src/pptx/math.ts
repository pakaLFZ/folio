/** KaTeX MathML converted to native Office Math inside DrawingML. */
import { renderMath } from "@folio/core";
import { mml2omml } from "mathml2omml-plus";

export function officeMath(tex: string, display: boolean): string {
  const rendered = renderMath(tex, display, "mathml");
  const mathml = /<math\b[^>]*>[\s\S]*?<\/math>/.exec(rendered)?.[0];
  if (!mathml) throw new Error("KaTeX produced no MathML");
  const converted = mml2omml(mathml);
  if (!converted.includes("<m:oMath")) throw new Error("MathML conversion produced no Office Math");
  const body = display ? `<m:oMathPara>${converted}</m:oMathPara>` : converted;
  return `<a14:m xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main">${body}</a14:m>`;
}
