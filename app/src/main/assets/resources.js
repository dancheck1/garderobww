// The standalone HTML supplies the same bytes from an embedded asset table.
export async function binary(name) {
  const response = await fetch('./' + name)
  if (!response.ok) throw Error('Файл недоступен')
  return response.arrayBuffer()
}
