// 📘 Notion — Props : les infos données à un composant, comme les paramètres d'une fonction.
//    Ex : <Avatar name="Alice" />
export function Avatar({ name }: { name: string }) {
  // Une couleur stable par nom : la somme des lettres choisit la teinte
  const hue = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0) * 7, 0) % 360
  return (
    <span className="avatar" style={{ background: `hsl(${hue} 38% 38%)` }} aria-hidden="true">
      {name.charAt(0).toUpperCase()}
    </span>
  )
}
