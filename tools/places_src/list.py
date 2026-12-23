# display name | district (when different) | admin1 state | other spellings.  Towns are the district headquarters.
S={'Karnataka':'19','Andhra Pradesh':'02','Tamil Nadu':'25','Telangana':'40','Kerala':'13','Puducherry':'22'}
L={}
L['Karnataka']='''Bagalkot||bagalkote
Ballari||bellary
Belagavi||belgaum,belgavi,belgaon
Devanahalli|Bengaluru Rural|bangalore rural
Bengaluru|Bengaluru Urban|bangalore,banglore,bengalooru
Bidar||
Chamarajanagar||chamrajnagar
Chikkaballapur||chikballapur
Chikkamagaluru||chikmagalur,chikmagaluru
Chitradurga||
Mangaluru|Dakshina Kannada|mangalore,south canara
Davanagere||davangere
Dharwad||dharwar
Hubballi|Dharwad|hubli
Gadag||gadag betageri
Hassan||
Haveri||
Kalaburagi||gulbarga,kalburgi
Madikeri|Kodagu|coorg,mercara
Kolar||
Koppal||koppala
Mandya||
Mysuru||mysore
Raichur||
Ramanagara|Bengaluru South|ramanagaram,ramnagar
Shivamogga||shimoga
Tumakuru||tumkur
Udupi||
Karwar|Uttara Kannada|north canara
Hosapete|Vijayanagara|hospet
Vijayapura||bijapur
Yadgir||yadagiri'''
L['Andhra Pradesh']='''Paderu|Alluri Sitharama Raju|
Anakapalli||anakapalle
Anantapur||anantapuramu,ananthapur
Rayachoti|Annamayya|rayachoty
Madanapalle|Annamayya|
Bapatla||
Chittoor||chittor
Amalapuram|Konaseema|
Rajamahendravaram|East Godavari|rajahmundry
Eluru||ellore
Guntur||
Amaravati|Guntur|amaravathi
Kakinada||
Machilipatnam|Krishna|masulipatnam,bandar
Kurnool||
Nandyal||
Vijayawada|NTR|bezawada
Narasaraopet|Palnadu|
Parvathipuram|Parvathipuram Manyam|parvatipuram
Ongole|Prakasam|
Markapur|Markapuram|markapuram
Rampachodavaram|Polavaram|
Nellore|Sri Potti Sriramulu Nellore|
Puttaparthi|Sri Sathya Sai|
Srikakulam||
Tirupati||tirupathi
Visakhapatnam||vizag,vishakapatnam,waltair
Vizianagaram||vijayanagaram
Bhimavaram|West Godavari|
Kadapa|YSR Kadapa|cuddapah'''
L['Tamil Nadu']='''Ariyalur||
Chengalpattu||chingleput
Chennai||madras
Coimbatore||kovai
Sulur|Coimbatore|
Cuddalore||
Dharmapuri||
Dindigul||
Erode||
Kallakurichi||
Kanchipuram||kancheepuram,kanchi
Nagercoil|Kanniyakumari|kanyakumari
Karur||
Krishnagiri||
Madurai||
Mayiladuthurai||mayavaram
Nagapattinam||nagapatnam
Namakkal||
Udhagamandalam|Nilgiris|ooty,udagamandalam,ootacamund
Perambalur||
Pudukkottai||pudukottai
Ramanathapuram||ramnad
Ranipet||ranipettai
Salem||
Sivaganga||sivagangai
Tenkasi||
Thanjavur||tanjore
Theni||
Thoothukudi||tuticorin
Tiruchirappalli||trichy,tiruchi
Tirunelveli||nellai,tinnevelly
Tirupathur||tirupattur
Tiruppur||tirupur
Tiruvallur||thiruvallur
Tiruvannamalai||thiruvannamalai
Tiruvarur||thiruvarur
Vellore||
Viluppuram||villupuram
Virudhunagar||'''
L['Telangana']='''Adilabad||
Kothagudem|Bhadradri Kothagudem|
Hanamkonda||hanumakonda,hanmakonda
Warangal||
Hyderabad||
Jagtial||jagitial
Jangaon||
Bhupalpally|Jayashankar Bhupalpally|
Gadwal|Jogulamba Gadwal|
Kamareddy||
Karimnagar||
Khammam||
Asifabad|Kumuram Bheem Asifabad|
Mahabubabad||
Mahabubnagar||mahbubnagar
Mancherial||
Medak||
Shamirpet|Medchal-Malkajgiri|medchal
Mulugu||
Nagarkurnool||
Nalgonda||
Narayanpet||
Nirmal||
Nizamabad||
Peddapalli||
Sircilla|Rajanna Sircilla|
Shamshabad|Ranga Reddy|rangareddy
Sangareddy||
Siddipet||
Suryapet||
Vikarabad||
Wanaparthy||
Bhongir|Yadadri Bhuvanagiri|bhuvanagiri'''
L['Kerala']='''Alappuzha||alleppey
Kochi|Ernakulam|cochin,ernakulam
Painavu|Idukki|idukki
Kannur||cannanore
Kasaragod||kasargod
Kollam||quilon
Kottayam||
Kozhikode||calicut
Malappuram||
Palakkad||palghat
Pathanamthitta||
Thiruvananthapuram||trivandrum
Thrissur||trichur
Kalpetta|Wayanad|wayanad'''
L['Puducherry']='''Puducherry||pondicherry,pondy
Karaikal||
Mahe||
Yanam||'''
CAPS='''New Delhi|Delhi|delhi
Mumbai|Maharashtra|bombay
Kolkata|West Bengal|calcutta
Jaipur|Rajasthan|
Lucknow|Uttar Pradesh|
Bhopal|Madhya Pradesh|
Patna|Bihar|
Ranchi|Jharkhand|
Raipur|Chhattisgarh|
Bhubaneswar|Odisha|bhubaneshwar
Gandhinagar|Gujarat|
Panaji|Goa|panjim
Chandigarh|Chandigarh|punjab,haryana
Shimla|Himachal Pradesh|simla
Dehradun|Uttarakhand|
Srinagar|Jammu and Kashmir|
Jammu|Jammu and Kashmir|
Leh|Ladakh|ladakh
Dispur|Assam|guwahati,gauhati
Shillong|Meghalaya|
Itanagar|Arunachal Pradesh|
Kohima|Nagaland|
Imphal|Manipur|
Aizawl|Mizoram|
Agartala|Tripura|
Gangtok|Sikkim|
Port Blair|Andaman and Nicobar Islands|sri vijaya puram
Kavaratti|Lakshadweep|lakshadweep
Daman|Dadra and Nagar Haveli and Daman and Diu|
Pune|Maharashtra|poona
Nagpur|Maharashtra|
Ahmedabad|Gujarat|amdavad
Surat|Gujarat|
Indore|Madhya Pradesh|
Kanpur|Uttar Pradesh|cawnpore
Varanasi|Uttar Pradesh|banaras,kashi
Amritsar|Punjab|
Jodhpur|Rajasthan|
Jaisalmer|Rajasthan|'''
