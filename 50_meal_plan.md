 Meal Suggestion Implementation Plan                                                                                  

                                                                                                                      

 Objective                                                                                                            

 Implement a "Daily Menu" feature that auto-generates a daily meal plan (Breakfast, Lunch, Dinner) optimized for the  

 user's daily caloric and macro goals. This includes renaming the existing "Connection" tab (or equivalent) to "Daily 

 Menu", moving "Connection to sports app" functionality to the "More" tab, and providing tools to modify and log      

 these meals.                                                                                                         

                                                                                                                      

 Key Files & Context                                                                                                  

  - Data Source: @50_basic_dishes_nutrition_eng.json (will be added to the project, e.g., in src/assets/data/).       

  - Navigation: src/navigation/AppTabs.tsx, src/navigation/MoreStack.tsx                                              

  - Screens: New DailyMenuScreen.tsx, updates to MoreScreen.tsx.                                                      

  - State/Services: New service/store to manage the daily generated menu, ensuring it persists on the device and      

    resets each day.                                                                                                  

                                                                                                                      

 Proposed Solution                                                                                                    

                                                                                                                      

  1. Tab & Navigation Updates:                                                                                        

     - Locate the "Connection" tab in the project routing and rename it to "Daily Menu".                              

     - Move the "Connection to sports app" UI/button into the "More" tab (MoreScreen.tsx).                            

                                                                                                                      

  2. Data Integration:                                                                                                

     - Import the provided JSON file containing 50 basic dishes.                                                      

     - Since the JSON values represent 100g portions, we will treat them as the base multiplier.                      

                                                                                                                      

  3. Daily Menu Logic & State:                                                                                        

     - Create a service that runs once per day to generate a daily menu.                                              

     - The generation algorithm will attempt to pick 3 meals (Breakfast, Lunch/Main Course, Dinner/Main Course) that  

       roughly align with the user's daily calorie and macro goals (available in currentProfile.goals).               

     - Save the generated menu locally (e.g., via AsyncStorage or the existing Firebase/local cache) so it persists   

       throughout the day.                                                                                            

                                                                                                                      

  4. Daily Menu UI (DailyMenuScreen.tsx):                                                                             

     - Header: Title and a "Shuffle All" icon button to randomly regenerate the entire day's menu.                    

     - Search Bar: A search input at the top to manually find dishes from the JSON list.                              

     - Meal List: Display the 3 suggested meals.                                                                      

     - Meal Actions:                                                                                                  

       - Change/Swap: Tap to replace a specific meal with another from the list.                                      

       - Remove: Remove a meal from the daily plan.                                                                   

       - Add New: Add an extra meal slot.                                                                             

       - Register: A button on each meal to log it.                                                                   

     - Weight Input: When "Register" is clicked, prompt the user for the portion weight (in grams), calculate the     

       final calories/macros, and add it to the day's logged meals.                                                   

                                                                                                                      

 Implementation Steps                                                                                                 

                                                                                                                      

  1. Setup Data: Add the JSON file to src/assets/ and create a TypeScript type/interface for it.                      

  2. Navigation: Update tab definitions to include DailyMenuStack (replacing Connection), and update MoreScreen.tsx   

     to include the "Connection to sports app" navigation item.                                                       

  3. State Management: Create a useDailyMenuStore (Zustand) or service to handle fetching the current day's menu or   

     generating a new one.                                                                                            

  4. UI Construction: Build DailyMenuScreen with the list of meals, search bar, and shuffle icon. Build a weight      

     input modal for the "Register" action.                                                                           

  5. Integration: Connect the "Register" button to the existing day log service.                                      

                                                                                                                      

 Verification & Testing                                                                                               

  - Verify that opening the app on a new day generates a new menu.                                                    

  - Verify that the total suggested calories roughly match the user's goal.                                           

  - Verify that shuffling works and replaces all meals.                                                               

  - Verify that "Register" prompts for weight, correctly multiplies the macros, and logs it in the Dashboard.         

  - Verify that "Connection to sports app" is accessible from the More tab. 