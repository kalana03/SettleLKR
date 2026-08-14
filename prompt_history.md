create a create trip form with simple minimal UI just needing the trip name, and choose from user names (able to select multiple)

expense splitter app.. 
User table, need user_id, name, email, contact number, username
Trip table, trip_id, trip_name, user_ids
Expense table - expense_id, user_id, amount, split_between, is_active
Create relational sql schema for this 

 create an API for the create_trip page so that it enters the data to the database.. before that, add a new column to the trip table, owner_id.. that should be the person creating the trip.. for now since logins are not made, make it a dummy user_id.. the trip members (users) should be added to the TripUser table with the trip_id, and the user_id

make some other pages.. so that.. the landing page shows the profile, and all his trips are shown in the home screen, also include a new trip button to create a new trip. It should direct to the create_trip form when the new_trip button is clicked. Then when submitted, should redirect back to the home screen to show all trips. When a trip is clicked, it should direct to a page, where all expenses are recorded with information regarding to that trip. It should also have a button new expense, redirecting to the new_expense form. The split have options of equally, exact amounts and percentage. Make this userflow

Rounding. If Rs. 100 is split three ways, someone ends up with an extra cent (i.e., a fraction of a rupee) somewhere. Show how your app handles this so that balances always reconcile to zero, not to Rs. 99.99 or Rs. 100.01. For this, lets add a column for the trip_user table, called bonus points. Initial value is 0 for each record. When an assymetrical(for equally split) payment comes in, first of all, divide the amounts equally, and get the remainder cent, and distribute one cent each in the order of ascending bonus points for that trip. When a cent is added a bonus point is added to that users, trip's bonus points. First of all plan and tell me the logic you understood. Don't implement.

its not cents its ruppees btw.. i just said cents to mention the decimals. yes and also implement edit and delete options for the payment. When we click on the payment it should open the details how it was split between the members. But when deleting we need the information of the bonus points of each person as well right. So create another table called bonus, and add the expense_id, user_id for only those who have bonus points been added, so that if a payment it modified the details are recorded.

improve the UI so that, when the exact amounts are added.. the final user's amount should autofill calculating the remaining amount (it should not be editable the last one). Do the same for the percentage as well.