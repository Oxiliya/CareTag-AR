// Optional password for a temporary Netlify Drop preview; never hardcode it.
export async function openApp(page,url=process.env.CARETAG_URL||'http://localhost:5177/'){
  const response=await page.goto(url);
  if(response?.status()===401&&await page.locator('input[type=password]').count()){
    const password=process.env.CARETAG_PREVIEW_PASSWORD;
    if(!password)throw Error('Preview is password-protected; set CARETAG_PREVIEW_PASSWORD.');
    await page.locator('input[type=password]').fill(password);
    await page.getByRole('button',{name:'Submit',exact:true}).click();
  }
  await page.locator('#start').waitFor({state:'attached',timeout:20000});
}
