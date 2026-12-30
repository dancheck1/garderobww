const groups = { tee: 'Верх', shirt: 'Верх', jumper: 'Верх', pants: 'Низ', shoe: 'Обувь', bag: 'Аксессуары' }
module.exports = async function selectType(page, key) {
  await page.click('#chooseType')
  await page.click('#types [data-group="' + groups[key] + '"]')
  await page.click('#types .typeGrid [data-type="' + key + '"]')
  await page.waitForSelector('#types', { state: 'detached' })
}
